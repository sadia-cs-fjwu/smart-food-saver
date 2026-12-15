const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    listing: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FoodListing",
      required: true,
    },
    listingTitle: {
      type: String,
      required: true,
    },
    listingCategory: {
      type: String,
      default: "",
    },
    imageUrl: {
      type: String,
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    originalUnitPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    pickupLocation: {
      type: String,
      required: true,
    },
    pickupCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["confirmed", "cancelled", "collected"],
      default: "confirmed",
      index: true,
    },
    cancelledAt: {
      type: Date,
    },
    collectedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Order", orderSchema);
