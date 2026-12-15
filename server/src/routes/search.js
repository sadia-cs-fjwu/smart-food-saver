const express = require("express");
const FoodListing = require("../models/FoodListing");
const SearchIndex = require("../models/SearchIndex");

const router = express.Router();
const stopWords = new Set(["a", "an", "and", "for", "from", "in", "of", "on", "or", "the", "to", "with"]);

function queryTerms(value) {
  return [...new Set(
    String(value || "")
      .toLowerCase()
      .match(/[a-z0-9]{2,}/g)
      ?.filter((term) => !stopWords.has(term))
      .slice(0, 10) || []
  )];
}

router.get("/", async (req, res, next) => {
  const query = String(req.query.q || "").trim();
  if (query.length > 120) {
    return res.status(400).json({ message: "Search text must be 120 characters or fewer." });
  }
  const terms = queryTerms(query);
  if (!terms.length) return res.json({ query, results: [] });

  try {
    const [indexEntries, listingCount] = await Promise.all([
      SearchIndex.find({ term: { $in: terms } }).lean(),
      FoodListing.countDocuments({ status: "available", quantity: { $gt: 0 } }),
    ]);
    const scores = new Map();
    for (const entry of indexEntries) {
      const inverseDocumentFrequency =
        1 + Math.log(1 + listingCount / (1 + entry.postings.length));
      for (const posting of entry.postings) {
        const id = String(posting.listing);
        scores.set(
          id,
          (scores.get(id) || 0) + posting.frequency * inverseDocumentFrequency
        );
      }
    }

    if (!scores.size) return res.json({ query, results: [] });
    const listings = await FoodListing.find({
      _id: { $in: [...scores.keys()] },
      status: "available",
      quantity: { $gt: 0 },
      $or: [
        { pickupDeadlineAt: { $gt: new Date() } },
        { pickupDeadlineAt: { $exists: false }, expiryAt: { $gt: new Date() } },
      ],
    }).select("-__v");
    const results = listings
      .map((listing) => ({ listing, score: scores.get(String(listing._id)) || 0 }))
      .sort((left, right) => right.score - left.score)
      .slice(0, 30);
    return res.json({ query, results });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
