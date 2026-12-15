const express = require("express");
const mongoose = require("mongoose");
const CrawlLog = require("../models/CrawlLog");
const FoodListing = require("../models/FoodListing");
const Order = require("../models/Order");
const User = require("../models/User");
const requireAuth = require("../middleware/requireAuth");
const requireRole = require("../middleware/requireRole");
const { publishListingEvent } = require("../realtime");
const { runSiteCrawler } = require("../services/siteCrawler");

const router = express.Router();
router.use(requireAuth, requireRole("admin"));

function requireObjectBody(req, res, next) {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    return res.status(400).json({ message: "Provide request data as a JSON object." });
  }
  return next();
}

router.get("/summary", async (req, res, next) => {
  try {
    const now = new Date();
    const firstDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 6));
    const activeWindow = [
      { pickupDeadlineAt: { $gt: now } },
      { pickupDeadlineAt: { $exists: false }, expiryAt: { $gt: now } },
    ];
    const [users, listings, orders, donations, dailyTotals] = await Promise.all([
      User.countDocuments(),
      FoodListing.countDocuments({
        status: "available",
        quantity: { $gt: 0 },
        $or: activeWindow,
      }),
      Order.countDocuments(),
      FoodListing.countDocuments({
        isDonation: true,
        status: "available",
        quantity: { $gt: 0 },
        $or: activeWindow,
      }),
      Order.aggregate([
        {
          $match: {
            status: "collected",
            $or: [
              { collectedAt: { $gte: firstDay } },
              { collectedAt: { $exists: false }, createdAt: { $gte: firstDay } },
            ],
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: { $ifNull: ["$collectedAt", "$createdAt"] },
                timezone: "UTC",
              },
            },
            foodSaved: { $sum: "$quantity" },
            moneySaved: {
              $sum: {
                $multiply: [
                  {
                    $subtract: [
                      { $ifNull: ["$originalUnitPrice", "$unitPrice"] },
                      "$unitPrice",
                    ],
                  },
                  "$quantity",
                ],
              },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const totalsByDay = new Map(dailyTotals.map((day) => [day._id, day]));
    const chart = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(firstDay.getTime() + index * 24 * 60 * 60 * 1000);
      const label = date.toISOString().slice(0, 10);
      const totals = totalsByDay.get(label);
      return {
        date: label,
        foodSaved: totals?.foodSaved || 0,
        moneySaved: Math.round(totals?.moneySaved || 0),
      };
    });

    return res.json({ summary: { users, listings, orders, donations }, chart });
  } catch (error) {
    return next(error);
  }
});

router.get("/users", async (req, res, next) => {
  try {
    const users = await User.find()
      .select("_id name email role isActive createdAt")
      .sort({ createdAt: -1 })
      .limit(500)
      .lean();
    return res.json({ users });
  } catch (error) {
    return next(error);
  }
});

router.patch("/users/:id", requireObjectBody, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "That user could not be found." });
    }
    const updates = {};
    if (Object.hasOwn(req.body, "role")) {
      if (!["customer", "seller", "admin"].includes(req.body.role)) {
        return res.status(400).json({ message: "Choose customer, seller, or admin as the user role." });
      }
      updates.role = req.body.role;
    }
    if (Object.hasOwn(req.body, "isActive")) {
      if (typeof req.body.isActive !== "boolean") {
        return res.status(400).json({ message: "Account status must be true or false." });
      }
      updates.isActive = req.body.isActive;
    }
    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "Provide a role or account status to update." });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "That user could not be found." });
    if (String(user._id) === String(req.user._id)) {
      return res.status(409).json({ message: "You cannot change your own administrator account here." });
    }
    const removingAdmin =
      user.role === "admin" &&
      ((updates.role && updates.role !== "admin") || updates.isActive === false);
    if (removingAdmin) {
      const otherActiveAdmins = await User.countDocuments({
        _id: { $ne: user._id },
        role: "admin",
        isActive: true,
      });
      if (otherActiveAdmins === 0) {
        return res.status(409).json({ message: "Keep at least one active administrator account." });
      }
    }

    Object.assign(user, updates);
    await user.save();
    return res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return next(error);
  }
});

router.get("/listings", async (req, res, next) => {
  try {
    const listings = await FoodListing.find()
      .sort({ createdAt: -1 })
      .limit(500)
      .select("-__v")
      .lean();
    return res.json({ listings });
  } catch (error) {
    return next(error);
  }
});

router.patch("/listings/:id", requireObjectBody, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "That listing could not be found." });
    }
    const allowedStatuses = ["available", "reserved", "sold", "expired"];
    const updates = {};
    if (Object.hasOwn(req.body, "status")) {
      if (!allowedStatuses.includes(req.body.status)) {
        return res.status(400).json({ message: "Choose a valid listing status." });
      }
      updates.status = req.body.status;
    }
    if (Object.hasOwn(req.body, "quantity")) {
      const quantity = req.body.quantity;
      if (!Number.isInteger(quantity) || quantity < 0) {
        return res.status(400).json({ message: "Listing quantity must be a non-negative whole number." });
      }
      updates.quantity = quantity;
    }
    if (Object.hasOwn(req.body, "isDonation")) {
      if (typeof req.body.isDonation !== "boolean") {
        return res.status(400).json({ message: "Donation status must be true or false." });
      }
      updates.isDonation = req.body.isDonation;
    }
    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "Provide a listing status, quantity, or donation flag." });
    }

    const listing = await FoodListing.findById(req.params.id);
    if (!listing) return res.status(404).json({ message: "That listing could not be found." });
    if (
      ["available", "reserved"].includes(updates.status) &&
      (updates.quantity ?? listing.quantity) < 1
    ) {
      return res.status(400).json({ message: "An available or reserved listing must have at least one item." });
    }
    if (
      updates.status === "available" &&
      (listing.pickupDeadlineAt || listing.expiryAt) <= new Date()
    ) {
      return res.status(409).json({ message: "The listing pickup window has passed; update its dates before making it available." });
    }
    if (updates.status === "sold") {
      if (updates.quantity !== undefined && updates.quantity > 0) {
        return res.status(400).json({ message: "A sold listing cannot have remaining quantity." });
      }
      updates.quantity = 0;
    }
    if (
      updates.isDonation === true &&
      (
        (updates.status ?? listing.status) !== "available" ||
        (updates.quantity ?? listing.quantity) < 1 ||
        (listing.pickupDeadlineAt || listing.expiryAt) <= new Date()
      )
    ) {
      return res.status(409).json({ message: "Only available leftover listings can be marked as donations." });
    }
    if (updates.isDonation === true && !listing.isDonation) {
      listing.donationPriceBefore = listing.price;
      listing.price = 0;
      listing.donationMarkedAt = new Date();
    } else if (updates.isDonation === false && listing.isDonation) {
      listing.price = listing.donationPriceBefore ?? listing.price;
      listing.donationPriceBefore = undefined;
      listing.donationMarkedAt = undefined;
    }
    Object.assign(listing, updates);
    await listing.save();
    publishListingEvent(req, "listing:updated", listing);
    return res.json({ listing });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    return next(error);
  }
});

router.get("/orders", async (req, res, next) => {
  try {
    const orders = await Order.find()
      .sort({ createdAt: -1 })
      .limit(500)
      .select("-__v")
      .populate("customer", "name email")
      .populate("seller", "name email")
      .lean();
    return res.json({ orders });
  } catch (error) {
    return next(error);
  }
});

router.patch("/orders/:id/status", requireObjectBody, async (req, res, next) => {
  const { status } = req.body;
  if (!["cancelled", "collected"].includes(status)) {
    return res.status(400).json({ message: "Administrators may cancel or mark an active order collected." });
  }

  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "That order could not be found." });
    }
    const order = await Order.findOneAndUpdate(
      { _id: req.params.id, status: "confirmed" },
      {
        $set: {
          status,
          ...(status === "cancelled" ? { cancelledAt: new Date() } : { collectedAt: new Date() }),
        },
      },
      { new: true }
    );
    if (!order) {
      const existing = await Order.findById(req.params.id).select("status");
      if (!existing) return res.status(404).json({ message: "That order could not be found." });
      return res.status(409).json({ message: "Only confirmed orders can be changed." });
    }

    if (status === "cancelled") {
      const listing = await FoodListing.findByIdAndUpdate(
        order.listing,
        {
          $inc: { quantity: order.quantity },
          $set: { status: "available" },
        },
        { new: true }
      );
      if (!listing) {
        await Order.updateOne(
          { _id: order._id, status: "cancelled" },
          { $set: { status: "confirmed" }, $unset: { cancelledAt: 1 } }
        );
        return res.status(409).json({ message: "The listing could not be restored; the order status was reverted." });
      }
      publishListingEvent(req, "listing:updated", listing);
    }
    return res.json({ order });
  } catch (error) {
    return next(error);
  }
});

router.post("/crawler/run", async (req, res, next) => {
  try {
    const result = await runSiteCrawler();
    return res.json({ message: "The local site crawl completed.", ...result });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    return next(error);
  }
});

router.get("/crawler/log", async (req, res, next) => {
  try {
    const entries = await CrawlLog.find()
      .sort({ timestamp: -1 })
      .limit(100)
      .select("-_id -__v")
      .lean();
    return res.json({ entries });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
