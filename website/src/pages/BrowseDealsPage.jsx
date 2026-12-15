import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getListings } from "../api";
import ListingCard from "../components/ListingCard";
import { getRecentlyViewed, getSavedBudget, saveBudget } from "../utils/cookies";
import DealsForYou from "../components/DealsForYou";
import { useMarketplaceUpdates } from "../realtime";

const categories = ["All", "Meals", "Bakery", "Produce", "Dairy", "Desserts"];

export default function BrowseDealsPage() {
  const [listings, setListings] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [budget, setBudget] = useState(getSavedBudget);
  const [recentListings, setRecentListings] = useState([]);
  const [recentError, setRecentError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const lastFilters = useRef(null);
  const listingsRequest = useRef(0);
  const handleMarketplaceUpdate = useCallback(() => {
    setRefreshVersion((version) => version + 1);
  }, []);
  const socketConnected = useMarketplaceUpdates(handleMarketplaceUpdate);

  const filters = useMemo(() => {
    const parsedBudget = budget.trim() === "" ? null : Number(budget);
    return {
      search: search.trim(),
      category: selectedCategory === "All" ? "" : selectedCategory,
      maxPrice:
        parsedBudget !== null && Number.isFinite(parsedBudget) && parsedBudget >= 0
          ? parsedBudget
          : "",
    };
  }, [budget, search, selectedCategory]);

  useEffect(() => {
    const filtersChanged = lastFilters.current !== filters;
    lastFilters.current = filters;
    if (filtersChanged) setLoading(true);
    setError("");
    const requestId = ++listingsRequest.current;
    const timer = window.setTimeout(() => {
      getListings(filters)
        .then(({ listings: results }) => {
          if (requestId === listingsRequest.current) setListings(results);
        })
        .catch((requestError) => {
          if (requestId === listingsRequest.current) setError(requestError.message);
        })
        .finally(() => {
          if (requestId === listingsRequest.current) setLoading(false);
        });
    }, 200);
    return () => {
      window.clearTimeout(timer);
      listingsRequest.current += 1;
    };
  }, [filters, refreshVersion]);

  useEffect(() => {
    let active = true;
    const recentIds = getRecentlyViewed();
    if (!recentIds.length) {
      setRecentListings([]);
      setRecentError("");
      return undefined;
    }

    getListings()
      .then(({ listings: allListings }) => {
        if (active) {
          setRecentListings(
            allListings.filter((listing) => recentIds.includes(String(listing._id)))
          );
          setRecentError("");
        }
      })
      .catch((requestError) => {
        if (active) setRecentError(requestError.message);
      });

    return () => { active = false; };
  }, [refreshVersion]);

  useEffect(() => {
    if (socketConnected) handleMarketplaceUpdate();
  }, [socketConnected, handleMarketplaceUpdate]);

  function updateBudget(value) {
    setBudget(value);
    if (value === "" || (Number.isFinite(Number(value)) && Number(value) >= 0)) {
      saveBudget(value);
    }
  }

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow"><span className="eyebrow-dot" /> GOOD FOOD DESERVES A SECOND CHANCE</span>
          <h1>Save Food.<br /><span>Save Money.</span><br />Reduce Waste.</h1>
          <p className="hero-description">
            Discover delicious surplus food from your neighborhood at prices
            that make you smile. A little less waste, a lot more good.
          </p>
          <a className="button button-primary hero-button" href="#discover">
            Find a tasty deal <span aria-hidden="true">→</span>
          </a>
          <div className="hero-proof">
            <span className="proof-icon" aria-hidden="true">✳</span>
            <span><strong>Good for your wallet.</strong> Even better for the planet.</span>
          </div>
        </div>
        <div className="hero-art" aria-label="Fresh produce and bakery items">
          <div className="hero-photo">
            <img
              src="https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1200&q=90"
              alt="Colorful fresh produce at a local market"
            />
          </div>
          <div className="floating-card savings-card">
            <span className="floating-icon" aria-hidden="true">✦</span>
            <span><strong>Up to 60% off</strong><small>on lovely local food</small></span>
          </div>
          <div className="floating-card location-card">
            <span className="location-pin" aria-hidden="true">⌖</span>
            <span><strong>Good food, nearby</strong><small>Discover your neighborhood</small></span>
          </div>
          <span className="hero-sparkle sparkle-one" aria-hidden="true">✳</span>
          <span className="hero-sparkle sparkle-two" aria-hidden="true">✦</span>
        </div>
        <div className="hero-bottom-note"><span>01</span> A better kind of grocery run</div>
      </section>

      <DealsForYou budget={budget} />

      <section className="discover-section" id="discover">
        <div className="section-heading">
          <div>
            <span className="eyebrow">FRESH FINDS, SMALLER PRICES</span>
            <h2>Today’s good finds<span className="heading-period">.</span></h2>
            <p>Rescued from going to waste. Ready to make your day.</p>
          </div>
          <div className="browse-filters">
            <label className="search-box">
              <span aria-hidden="true">⌕</span>
              <span className="visually-hidden">Search food or location</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search food or location"
              />
            </label>
            <label className="budget-filter">
              <span>Max budget (PKR)</span>
              <input
                type="number"
                min="0"
                step="50"
                value={budget}
                onChange={(event) => updateBudget(event.target.value)}
                placeholder="Any price"
                aria-label="Maximum deal price in Pakistani rupees"
              />
            </label>
          </div>
        </div>
        <p className={`live-update-status${socketConnected ? " live-update-connected" : ""}`} role="status">
          {socketConnected ? "Live deal updates connected" : "Connecting to live deal updates…"}
        </p>

        <div className="category-list" aria-label="Filter by food category">
          {categories.map((category) => (
            <button
              className={`category-chip${selectedCategory === category ? " selected" : ""}`}
              key={category}
              onClick={() => setSelectedCategory(category)}
              aria-pressed={selectedCategory === category}
            >
              {category}
            </button>
          ))}
        </div>

        {error && <div className="inline-message error-message" role="alert">{error}</div>}
        {loading ? (
          <div className="empty-state" role="status">Finding the freshest deals…</div>
        ) : listings.length ? (
          <div className="listing-grid">
            {listings.map((listing) => <ListingCard key={listing._id} listing={listing} />)}
          </div>
        ) : (
          <div className="empty-state">
            <span aria-hidden="true">🌱</span>
            <h3>No matching finds just yet</h3>
            <p>Try a different search, category, or budget.</p>
          </div>
        )}
      </section>

      {(recentListings.length > 0 || recentError) && (
        <section className="recent-section">
          <div className="section-heading">
            <div><span className="eyebrow">PICK UP WHERE YOU LEFT OFF</span>
              <h2>Recently viewed<span className="heading-period">.</span></h2></div>
          </div>
          {recentError && <div className="inline-message error-message" role="alert">{recentError}</div>}
          {recentListings.length > 0 && (
            <div className="listing-grid">
              {recentListings.map((listing) => <ListingCard key={listing._id} listing={listing} />)}
            </div>
          )}
        </section>
      )}

      <section className="how-section" id="how-it-works">
        <div className="how-intro">
          <span className="eyebrow">THREE EASY STEPS</span>
          <h2>Good food.<br />Good feeling.</h2>
          <p>Make a small choice that feels good in every way.</p>
        </div>
        <div className="how-step">
          <span className="step-number">01</span><span className="step-icon" aria-hidden="true">⌕</span>
          <h3>Find your favorite</h3><p>Browse delicious surplus food from shops and kitchens around you.</p>
        </div>
        <div className="how-step">
          <span className="step-number">02</span><span className="step-icon" aria-hidden="true">♡</span>
          <h3>Save a tasty deal</h3><p>Choose something lovely and enjoy a little extra value.</p>
        </div>
        <div className="how-step">
          <span className="step-number">03</span><span className="step-icon" aria-hidden="true">✳</span>
          <h3>Pick up & feel good</h3><p>Collect your food locally and help keep good things on the table.</p>
        </div>
      </section>
    </>
  );
}
