const mongoose = require("mongoose");

const crawlLogSchema = new mongoose.Schema(
  {
    runId: {
      type: String,
      required: true,
      index: true,
    },
    level: {
      type: String,
      enum: ["info", "warning", "error"],
      required: true,
    },
    path: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
      maxlength: 500,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      expires: 60 * 60 * 24 * 90,
    },
  },
  { versionKey: false }
);

crawlLogSchema.index({ timestamp: -1 });

module.exports = mongoose.model("CrawlLog", crawlLogSchema);
