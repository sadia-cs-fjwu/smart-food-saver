const mongoose = require("mongoose");

const postingSchema = new mongoose.Schema(
  {
    listing: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FoodListing",
      required: true,
    },
    frequency: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { _id: false }
);

const searchIndexSchema = new mongoose.Schema(
  {
    term: {
      type: String,
      required: true,
      unique: true,
    },
    postings: {
      type: [postingSchema],
      default: [],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("SearchIndex", searchIndexSchema);
