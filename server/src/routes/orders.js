const crypto = require("crypto");
const express = require("express");
const mongoose = require("mongoose");
const PDFDocument = require("pdfkit");
const FoodListing = require("../models/FoodListing");
const Order = require("../models/Order");
const requireAuth = require("../middleware/requireAuth");
const requireRole = require("../middleware/requireRole");
const { publishListingEvent } = require("../realtime");

const router = express.Router();

async function createPickupCode() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!(await Order.exists({ pickupCode: code }))) return code;
  }
  throw new Error("Could not generate a unique pickup code.");
}

function csvCell(value) {
  const text = String(value ?? "");
  const safeText = /^[=+\-@\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

function getUtcDayRange(value) {
  const dateText = value || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) return null;
  const start = new Date(`${dateText}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || start.toISOString().slice(0, 10) !== dateText) {
    return null;
  }
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { dateText, start, end };
}

router.post("/", requireAuth, requireRole("customer"), async (req, res, next) => {
  let reservedListing;
  const quantity = Number(req.body.quantity);
  const { listingId } = req.body;

  if (!mongoose.isValidObjectId(listingId)) {
    return res.status(400).json({ message: "Choose a valid food deal." });
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    return res.status(400).json({ message: "Order quantity must be a whole number greater than zero." });
  }

  try {
    const currentListing = await FoodListing.findById(listingId);
    if (!currentListing || currentListing.status !== "available") {
      return res.status(404).json({ message: "That food deal is no longer available." });
    }
    if (!currentListing.seller) {
      return res.status(409).json({
        message: "This seller is not set up for pickup-code orders yet. Please choose another deal.",
      });
    }
    const pickupDeadline = currentListing.pickupDeadlineAt || currentListing.expiryAt;
    if (pickupDeadline <= new Date()) {
      return res.status(409).json({ message: "The pickup window for this deal has passed." });
    }

    reservedListing = await FoodListing.findOneAndUpdate(
      { _id: listingId, status: "available", quantity: { $gte: quantity } },
      { $inc: { quantity: -quantity } },
      { new: true }
    );
    if (!reservedListing) {
      return res.status(409).json({ message: "There is not enough quantity left for this order." });
    }
    if (reservedListing.quantity === 0) {
      await FoodListing.updateOne(
        { _id: listingId, quantity: 0, status: "available" },
        { $set: { status: "sold" } }
      );
      reservedListing.status = "sold";
    }

    const pickupCode = await createPickupCode();
    const order = await Order.create({
      customer: req.user._id,
      seller: reservedListing.seller,
      listing: reservedListing._id,
      listingTitle: reservedListing.title,
      listingCategory: reservedListing.category,
      imageUrl: reservedListing.imageUrl,
      quantity,
      unitPrice: reservedListing.price,
      originalUnitPrice: reservedListing.originalPrice,
      pickupLocation: reservedListing.pickupLocation,
      pickupCode,
    });
    publishListingEvent(req, "order:placed", reservedListing, { quantityOrdered: quantity });
    return res.status(201).json({ order });
  } catch (error) {
    if (reservedListing) {
      try {
        await FoodListing.updateOne(
          { _id: reservedListing._id },
          {
            $inc: { quantity },
            $set: { status: "available" },
          }
        );
      } catch (restoreError) {
        console.error("Could not restore listing quantity after order failure:", restoreError);
      }
    }
    return next(error);
  }
});

router.get("/mine", requireAuth, requireRole("customer"), async (req, res, next) => {
  try {
    const orders = await Order.find({ customer: req.user._id })
      .sort({ createdAt: -1 })
      .select("-__v");
    return res.json({ orders });
  } catch (error) {
    return next(error);
  }
});

router.get("/mine/categories", requireAuth, requireRole("customer"), async (req, res, next) => {
  try {
    const categories = await Order.aggregate([
      { $match: { customer: req.user._id } },
      {
        $lookup: {
          from: FoodListing.collection.name,
          localField: "listing",
          foreignField: "_id",
          as: "listingInfo",
        },
      },
      {
        $project: {
          category: {
            $cond: [
              { $ne: [{ $ifNull: ["$listingCategory", ""] }, ""] },
              "$listingCategory",
              { $arrayElemAt: ["$listingInfo.category", 0] },
            ],
          },
        },
      },
      { $match: { category: { $type: "string", $ne: "" } } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
    ]);
    return res.json({
      categories: categories.map(({ _id, count }) => ({ category: _id, count })),
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/seller", requireAuth, requireRole("seller"), async (req, res, next) => {
  try {
    const orders = await Order.find({ seller: req.user._id })
      .sort({ createdAt: -1 })
      .select("-__v");
    return res.json({ orders });
  } catch (error) {
    return next(error);
  }
});

router.get(
  "/seller/export.csv",
  requireAuth,
  requireRole("seller"),
  async (req, res, next) => {
    const range = getUtcDayRange(req.query.date);
    if (!range) {
      return res.status(400).json({ message: "Export date must be a real date in YYYY-MM-DD format." });
    }

    try {
      const orders = await Order.find({
        seller: req.user._id,
        createdAt: { $gte: range.start, $lt: range.end },
      }).sort({ createdAt: 1 });
      const rows = [
        ["Order ID", "Deal", "Quantity", "Unit price (PKR)", "Total (PKR)", "Status", "Pickup code", "Pickup location"],
        ...orders.map((order) => [
          order._id,
          order.listingTitle,
          order.quantity,
          order.unitPrice,
          order.quantity * order.unitPrice,
          order.status,
          order.pickupCode,
          order.pickupLocation,
        ]),
      ];
      const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="smart-food-saver-orders-${range.dateText}.csv"`
      );
      return res.send(csv);
    } catch (error) {
      return next(error);
    }
  }
);

router.get(
  "/:id/receipt.pdf",
  requireAuth,
  requireRole("customer"),
  async (req, res, next) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "That order could not be found." });
    }
    try {
      const order = await Order.findOne({
        _id: req.params.id,
        customer: req.user._id,
      });
      if (!order) {
        return res.status(404).json({ message: "That order could not be found." });
      }

      const receipt = new PDFDocument({ size: "A4", margin: 54 });
      receipt.info.Title = `Smart Food Saver receipt ${order._id}`;
      receipt.on("error", next);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="smart-food-saver-receipt-${order._id}.pdf"`
      );
      receipt.pipe(res);
      receipt.fontSize(22).fillColor("#163f2a").text("Smart Food Saver");
      receipt.moveDown(0.5).fontSize(13).fillColor("#23332a").text("Pickup order receipt");
      receipt.moveDown().fontSize(10).fillColor("#56645a");
      receipt.text(`Order: ${order._id}`);
      receipt.text(`Placed: ${order.createdAt.toISOString()}`);
      receipt.text(`Status: ${order.status}`);
      receipt.moveDown().fontSize(14).fillColor("#163f2a").text(order.listingTitle);
      receipt.moveDown(0.5).fontSize(11).fillColor("#56645a");
      receipt.text(`Quantity: ${order.quantity}`);
      receipt.text(`Price per unit: PKR ${order.unitPrice.toFixed(2)}`);
      receipt.text(`Due at pickup: PKR ${(order.quantity * order.unitPrice).toFixed(2)}`);
      receipt.text(`Pickup location: ${order.pickupLocation}`);
      receipt.text(`Pickup code: ${order.pickupCode}`);
      receipt.moveDown().fontSize(10).fillColor("#758078").text(
        order.unitPrice === 0
          ? "This is a donation. No payment is due at pickup."
          : "Payment is due directly to the seller at pickup."
      );
      receipt.end();
      return undefined;
    } catch (error) {
      return next(error);
    }
  }
);

router.get("/:id", requireAuth, requireRole("customer"), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "That order could not be found." });
    }
    const order = await Order.findOne({
      _id: req.params.id,
      customer: req.user._id,
    }).select("-__v");
    if (!order) {
      return res.status(404).json({ message: "That order could not be found." });
    }
    return res.json({ order });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/:id/cancel",
  requireAuth,
  requireRole("customer"),
  async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "That order could not be found." });
      }
      const order = await Order.findOneAndUpdate(
        {
          _id: req.params.id,
          customer: req.user._id,
          status: "confirmed",
        },
        { $set: { status: "cancelled", cancelledAt: new Date() } },
        { new: true }
      );
      if (!order) {
        const existingOrder = await Order.findOne({
          _id: req.params.id,
          customer: req.user._id,
        }).select("status");
        if (!existingOrder) {
          return res.status(404).json({ message: "That order could not be found." });
        }
        return res.status(409).json({ message: "This order can no longer be cancelled." });
      }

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
        return res.status(409).json({ message: "The listing could not be restored; please contact the seller." });
      }
      publishListingEvent(req, "listing:updated", listing);
      return res.json({ order });
    } catch (error) {
      return next(error);
    }
  }
);

router.post(
  "/verify",
  requireAuth,
  requireRole("seller"),
  async (req, res, next) => {
    const pickupCode = String(req.body.pickupCode || "").trim();
    if (!/^\d{6}$/.test(pickupCode)) {
      return res.status(400).json({ message: "Enter the six-digit pickup code." });
    }

    try {
      const order = await Order.findOneAndUpdate(
        {
          pickupCode,
          seller: req.user._id,
          status: "confirmed",
        },
        { $set: { status: "collected", collectedAt: new Date() } },
        { new: true }
      );
      if (!order) {
        return res.status(404).json({
          message: "No active pickup with that code was found for your seller account.",
        });
      }
      return res.json({ order });
    } catch (error) {
      return next(error);
    }
  }
);

module.exports = router;
