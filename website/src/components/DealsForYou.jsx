import { useCallback, useEffect, useState } from "react";
import { getListings, getOrderCategoryHistory } from "../api";
import { useAuth } from "../auth/AuthContext";
import ListingCard from "./ListingCard";
import { getRecentlyViewed } from "../utils/cookies";
import { useMarketplaceUpdates } from "../realtime";

const urgencyWindow = 6 * 60 * 60 * 1000;

function scoreDeal(listing, orderCategories, recentlyViewedCategories, recentIds, budget) {
  let score = 0;
  const category = String(listing.category || "").toLowerCase();

  // Past purchases reveal category preferences; cap the boost so one category cannot dominate.
  score += Math.min(orderCategories.get(category) || 0, 5) * 3;
  // Recently viewed categories add a smaller discovery signal; the exact same deal gets a slight penalty.
  if (recentlyViewedCategories.has(category)) score += 2;
  if (recentIds.has(String(listing._id))) score -= 2;
  // Respect the saved budget without hiding useful deals that are just above it.
  if (budget !== null) score += listing.price <= budget ? 3 : -2;

  // Deals with a closing pickup window receive a gradual boost, capped at three points.
  const deadline = new Date(listing.pickupDeadlineAt || listing.expiryAt).getTime();
  const timeLeft = deadline - Date.now();
  if (timeLeft > 0) score += 3 * Math.max(0, 1 - timeLeft / urgencyWindow);
  return score;
}

export default function DealsForYou({ budget: savedBudget }) {
  const { user } = useAuth();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const handleMarketplaceUpdate = useCallback(() => {
    setRefreshVersion((version) => version + 1);
  }, []);
  useMarketplaceUpdates(handleMarketplaceUpdate);

  useEffect(() => {
    let active = true;
    const recentIds = getRecentlyViewed();
    const budgetValue = savedBudget.trim();
    const parsedBudget = budgetValue === "" ? null : Number(budgetValue);
    const budget = parsedBudget !== null && Number.isFinite(parsedBudget) && parsedBudget >= 0
      ? parsedBudget
      : null;

    setLoading(true);
    setError("");
    Promise.all([
      getListings(),
      user?.role === "customer" ? getOrderCategoryHistory() : Promise.resolve({ categories: [] }),
    ])
      .then(([listingResult, historyResult]) => {
        if (!active) return;
        const orderCategories = new Map();
        historyResult.categories.forEach(({ category, count }) => {
          const normalizedCategory = String(category || "").toLowerCase();
          if (normalizedCategory) orderCategories.set(normalizedCategory, count);
        });
        const recentlyViewedCategories = new Set(
          listingResult.listings
            .filter((listing) => recentIds.includes(String(listing._id)))
            .map((listing) => String(listing.category || "").toLowerCase())
        );
        const recentIdSet = new Set(recentIds.map(String));
        const ranked = listingResult.listings
          .map((listing) => ({
            listing,
            score: scoreDeal(listing, orderCategories, recentlyViewedCategories, recentIdSet, budget),
          }))
          .sort((left, right) => right.score - left.score)
          .slice(0, 3)
          .map(({ listing }) => listing);
        setListings(ranked);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [user?.role, savedBudget, refreshVersion]);

  if (!loading && !error && !listings.length) return null;
  return (
    <section className="recommendation-section">
      <div className="section-heading">
        <div>
          <span className="eyebrow">A THOUGHTFUL PLACE TO START</span>
          <h2>Deals for you<span className="heading-period">.</span></h2>
          <p>Picked using your food interests, budget, and pickup time.</p>
        </div>
      </div>
      {error && <div className="inline-message error-message" role="alert">{error}</div>}
      {loading ? (
        <div className="empty-state" role="status">Finding deals you may love…</div>
      ) : listings.length ? (
        <div className="listing-grid">
          {listings.map((listing) => <ListingCard key={listing._id} listing={listing} />)}
        </div>
      ) : (
        <div className="empty-state">There are no deals to recommend right now.</div>
      )}
    </section>
  );
}
