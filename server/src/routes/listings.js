const express = require("express");
const multer = require("multer");
const mongoose = require("mongoose");
const FoodListing = require("../models/FoodListing");
const requireAuth = require("../middleware/requireAuth");
const requireRole = require("../middleware/requireRole");
const { publishListingEvent } = require("../realtime");

const router = express.Router();
const categories = ["Bakery", "Meals", "Produce", "Dairy", "Desserts"];
const imageContentTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    if (!imageContentTypes.has(file.mimetype)) {
      return callback(new Error("Upload a JPG, PNG, or WebP food photo."));
    }
    return callback(null, true);
  },
});

function handlePhotoUpload(req, res, next) {
  upload.single("image")(req, res, (error) => {
    if (!error) return next();
    const message =
      error.code === "LIMIT_FILE_SIZE"
        ? "The photo must be 5 MB or smaller."
        : error.message;
    return res.status(400).json({ message });
  });
}

function parseDate(value, label, fallback) {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? { error: `${label} must be a valid date and time.` }
    : date;
}

function listingData(body, user, imageUrl, existingListing) {
  const title = String(body.title || "").trim();
  const description = String(body.description || "").trim();
  const category = String(body.category || "");
  const pickupLocation = String(body.pickupLocation || "").trim();
  const unit = String(body.unit || "pack").trim();
  const price = existingListing?.isDonation ? 0 : Number(body.price);
  const originalPrice = Number(body.originalPrice);
  const quantity = Number(body.quantity);

  if (!title || !description || !pickupLocation) {
    return { error: "Title, description, and pickup location are required." };
  }
  if (!categories.includes(category)) {
    return { error: "Choose a valid food category." };
  }
  if (!Number.isFinite(price) || price < 0 || !Number.isFinite(originalPrice) || originalPrice < price) {
    return { error: "Enter valid prices; the original price must be at least the deal price." };
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { error: "Available quantity must be a whole number greater than zero." };
  }

  const expiryAt = parseDate(body.expiryAt, "Best-before time");
  if (expiryAt.error || !expiryAt) {
    return { error: expiryAt.error || "Best-before time is required." };
  }
  const preparedAt = parseDate(body.preparedAt, "Prepared time", new Date());
  if (preparedAt.error) return { error: preparedAt.error };
  const pickupDeadlineAt = parseDate(body.pickupDeadlineAt, "Pickup deadline", expiryAt);
  if (pickupDeadlineAt.error) return { error: pickupDeadlineAt.error };
  const now = new Date();
  if (preparedAt > now) {
    return { error: "Prepared time cannot be in the future." };
  }
  if (expiryAt <= now || pickupDeadlineAt <= now) {
    return { error: "Best-before time and pickup deadline must be in the future." };
  }
  if (pickupDeadlineAt > expiryAt) {
    return { error: "Pickup deadline cannot be after the best-before time." };
  }

  const selectedImage = imageUrl || String(body.imageUrl || existingListing?.imageUrl || "");
  const isExistingImage = existingListing && selectedImage === existingListing.imageUrl;
  const isUploadedImage = /^\/api\/listings\/[a-f\d]{24}\/image$/i.test(selectedImage);
  if (!selectedImage || (!isExistingImage && !isUploadedImage && !/^https?:\/\//i.test(selectedImage))) {
    return { error: "Upload a food photo or provide a valid image URL." };
  }

  const allergens = String(body.allergens || "")
    .split(",")
    .map((allergen) => allergen.trim())
    .filter(Boolean)
    .slice(0, 20);

  return {
    data: {
      title,
      description,
      category,
      price,
      originalPrice,
      quantity,
      unit: unit || "pack",
      pickupLocation,
      expiryAt,
      preparedAt,
      pickupDeadlineAt,
      allergens,
      imageUrl: selectedImage,
      sellerName: user.name,
      seller: user._id,
      isDonation: Boolean(existingListing?.isDonation),
      donationPriceBefore: existingListing?.donationPriceBefore,
      donationMarkedAt: existingListing?.donationMarkedAt,
    },
  };
}

router.get("/", async (req, res, next) => {
  try {
    const filter = { status: "available", quantity: { $gt: 0 } };
    const { category, search, maxPrice } = req.query;

    if (category && category !== "All") {
      if (!categories.includes(category)) {
        return res.status(400).json({ message: "Choose a valid food category." });
      }
      filter.category = category;
    }
    if (maxPrice !== undefined && maxPrice !== "") {
      const parsedMaxPrice = Number(maxPrice);
      if (!Number.isFinite(parsedMaxPrice) || parsedMaxPrice < 0) {
        return res.status(400).json({ message: "Maximum price must be a valid non-negative amount." });
      }
      filter.price = { $lte: parsedMaxPrice };
    }
    if (search) {
      const safeSearch = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchPattern = new RegExp(safeSearch, "i");
      filter.$or = [
        { title: searchPattern },
        { description: searchPattern },
        { pickupLocation: searchPattern },
        { sellerName: searchPattern },
      ];
    }
    filter.$and = [
      {
        $or: [
          { pickupDeadlineAt: { $gt: new Date() } },
          {
            pickupDeadlineAt: { $exists: false },
            expiryAt: { $gt: new Date() },
          },
        ],
      },
    ];

    const listings = await FoodListing.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .select("-__v");

    return res.json({ listings });
  } catch (error) {
    return next(error);
  }
});

router.get(
  "/mine/:id",
  requireAuth,
  requireRole("seller"),
  async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "That food listing could not be found." });
      }
      const listing = await FoodListing.findOne({
        _id: req.params.id,
        seller: req.user._id,
      }).select("-__v");
      if (!listing) {
        return res.status(404).json({ message: "That food listing could not be found." });
      }
      return res.json({ listing });
    } catch (error) {
      return next(error);
    }
  }
);

router.get("/mine", requireAuth, requireRole("seller"), async (req, res, next) => {
  try {
    const listings = await FoodListing.find({ seller: req.user._id })
      .sort({ createdAt: -1 })
      .select("-__v");
    return res.json({ listings });
  } catch (error) {
    return next(error);
  }
});

router.post(
  "/",
  requireAuth,
  requireRole("seller"),
  handlePhotoUpload,
  async (req, res, next) => {
    try {
      const listingId = new mongoose.Types.ObjectId();
      const imageUrl = req.file ? `/api/listings/${listingId}/image` : "";
      const result = listingData(req.body, req.user, imageUrl);
      if (result.error) {
        return res.status(400).json({ message: result.error });
      }
      const listing = await FoodListing.create({
        ...result.data,
        _id: listingId,
        ...(req.file
          ? {
              imageData: req.file.buffer,
              imageContentType: req.file.mimetype,
            }
          : {}),
      });
      publishListingEvent(req, "listing:updated", listing);
      return res.status(201).json({ listing });
    } catch (error) {
      if (error.name === "ValidationError") {
        return res.status(400).json({ message: error.message });
      }
      return next(error);
    }
  }
);

router.patch(
  "/:id",
  requireAuth,
  requireRole("seller"),
  handlePhotoUpload,
  async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "That food listing could not be found." });
      }
      const listing = await FoodListing.findOne({
        _id: req.params.id,
        seller: req.user._id,
      });
      if (!listing) {
        return res.status(404).json({ message: "That food listing could not be found." });
      }

      const imageUrl = req.file ? `/api/listings/${listing._id}/image` : "";
      const result = listingData(req.body, req.user, imageUrl, listing);
      if (result.error) {
        return res.status(400).json({ message: result.error });
      }
      Object.assign(listing, result.data);
      if (req.file) {
        listing.imageData = req.file.buffer;
        listing.imageContentType = req.file.mimetype;
      }
      if (listing.status === "sold" || listing.status === "expired") {
        listing.status = "available";
      }
      await listing.save();
      publishListingEvent(req, "listing:updated", listing);
      return res.json({ listing });
    } catch (error) {
      if (error.name === "ValidationError") {
        return res.status(400).json({ message: error.message });
      }
      return next(error);
    }
  }
);

router.post(
  "/:id/donation",
  requireAuth,
  requireRole("seller"),
  async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: "That food listing could not be found." });
      }
      const listing = await FoodListing.findOne({
        _id: req.params.id,
        seller: req.user._id,
      });
      if (!listing) {
        return res.status(404).json({ message: "That food listing could not be found." });
      }
      if (
        listing.status !== "available" ||
        listing.quantity < 1 ||
        (listing.pickupDeadlineAt || listing.expiryAt) <= new Date()
      ) {
        return res.status(409).json({ message: "Only available leftover food can be marked as a donation." });
      }
      if (listing.isDonation) {
        return res.status(409).json({ message: "This listing is already marked as a donation." });
      }

      listing.donationPriceBefore = listing.price;
      listing.price = 0;
      listing.isDonation = true;
      listing.donationMarkedAt = new Date();
      await listing.save();
      publishListingEvent(req, "listing:updated", listing);
      return res.json({ listing });
    } catch (error) {
      if (error.name === "ValidationError") {
        return res.status(400).json({ message: error.message });
      }
      return next(error);
    }
  }
);

router.get("/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "That food listing could not be found." });
    }
    const listing = await FoodListing.findOne({
      _id: req.params.id,
      status: "available",
      quantity: { $gt: 0 },
    }).select("-__v");
    if (
      !listing ||
      (listing.pickupDeadlineAt || listing.expiryAt) <= new Date()
    ) {
      return res.status(404).json({ message: "That food deal is no longer available." });
    }
    return res.json({ listing });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id/image", async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: "That food photo could not be found." });
  }

  try {
    const listing = await FoodListing.findById(req.params.id)
      .select("+imageData +imageContentType");
    if (!listing?.imageData || !listing.imageContentType) {
      return res.status(404).json({ message: "That food photo could not be found." });
    }

    res.set({
      "Cache-Control": "public, max-age=3600",
      "Content-Type": listing.imageContentType,
      "X-Content-Type-Options": "nosniff",
    });
    return res.send(listing.imageData);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
