const mongoose = require("mongoose");

const foodListingSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    category: {
      type: String,
      required: true,
      enum: ["Bakery", "Meals", "Produce", "Dairy", "Desserts"],
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    originalPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    unit: {
      type: String,
      required: true,
      trim: true,
      default: "pack",
    },
    pickupLocation: {
      type: String,
      required: true,
      trim: true,
    },
    expiryAt: {
      type: Date,
      required: true,
    },
    preparedAt: {
      type: Date,
      default: Date.now,
    },
    pickupDeadlineAt: {
      type: Date,
    },
    allergens: {
      type: [String],
      default: [],
    },
    imageUrl: {
      type: String,
      required: true,
    },
    imageData: {
      type: Buffer,
      select: false,
    },
    imageContentType: {
      type: String,
      enum: ["image/jpeg", "image/png", "image/webp"],
      select: false,
    },
    sellerName: {
      type: String,
      required: true,
      trim: true,
    },
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    status: {
      type: String,
      enum: ["available", "reserved", "sold", "expired"],
      default: "available",
      index: true,
    },
    isDonation: {
      type: Boolean,
      default: false,
    },
    donationPriceBefore: {
      type: Number,
      min: 0,
    },
    donationMarkedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(document, result) {
        delete result.imageData;
        delete result.imageContentType;
        return result;
      },
    },
  }
);

foodListingSchema.pre("validate", function () {
  if (this.originalPrice < this.price) {
    this.invalidate(
      "originalPrice",
      "Original price must be greater than or equal to the offer price."
    );
  }
});

foodListingSchema.index({ status: 1, createdAt: -1 });
foodListingSchema.index({ seller: 1, createdAt: -1 });

module.exports = mongoose.model("FoodListing", foodListingSchema);
