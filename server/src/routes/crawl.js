const express = require("express");
const mongoose = require("mongoose");
const FoodListing = require("../models/FoodListing");

const router = express.Router();

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function renderPage(title, body) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)} | Smart Food Saver</title></head>
<body><header><a href="/crawl">Smart Food Saver deals</a></header><main><h1>${escapeHtml(title)}</h1>${body}</main></body>
</html>`;
}

router.get("/", async (req, res, next) => {
  try {
    const listings = await FoodListing.find({
      status: "available",
      quantity: { $gt: 0 },
      $or: [
        { pickupDeadlineAt: { $gt: new Date() } },
        { pickupDeadlineAt: { $exists: false }, expiryAt: { $gt: new Date() } },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(200)
      .select("_id title category description pickupLocation price originalPrice sellerName");
    const links = listings.map((listing) => `
      <article>
        <h2><a href="/crawl/deals/${listing._id}">${escapeHtml(listing.title)}</a></h2>
        <p>${escapeHtml(listing.category)} · PKR ${listing.price} · ${escapeHtml(listing.pickupLocation)}</p>
        <p>${escapeHtml(listing.description)}</p>
      </article>`).join("\n");
    res.type("html").send(renderPage("Browse surplus food deals", links || "<p>No active deals are available.</p>"));
  } catch (error) {
    return next(error);
  }
});

router.get("/deals/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).type("html").send(renderPage("Deal not found", "<p>This deal could not be found.</p>"));
    }
    const now = new Date();
    const listing = await FoodListing.findOne({
      _id: req.params.id,
      status: "available",
      quantity: { $gt: 0 },
      $or: [
        { pickupDeadlineAt: { $gt: now } },
        { pickupDeadlineAt: { $exists: false }, expiryAt: { $gt: now } },
      ],
    }).select("_id title category description pickupLocation price originalPrice sellerName expiryAt");
    if (!listing) {
      return res.status(404).type("html").send(renderPage("Deal not found", "<p>This deal is no longer available.</p>"));
    }

    const body = `
      <article>
        <p>${escapeHtml(listing.category)} · ${escapeHtml(listing.sellerName)}</p>
        <p>${escapeHtml(listing.description)}</p>
        <p>Price: PKR ${listing.price}; original price: PKR ${listing.originalPrice}</p>
        <p>Pickup: ${escapeHtml(listing.pickupLocation)}</p>
        <p>Best before: ${escapeHtml(listing.expiryAt.toISOString())}</p>
        <a href="/crawl">All current deals</a>
      </article>`;
    return res.type("html").send(renderPage(listing.title, body));
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
