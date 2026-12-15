import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getListing, resolveImageUrl } from "../api";
import { useAuth } from "../auth/AuthContext";
import { currency } from "../components/ListingCard";
import { rememberViewedListing } from "../utils/cookies";
import { formatDateTime } from "../utils/dates";
import { useMarketplaceUpdates } from "../realtime";

export default function FoodDetailsPage() {
  const { listingId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [listing, setListing] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const latestRequest = useRef(0);

  const loadListing = useCallback((showLoading = false) => {
    const requestId = ++latestRequest.current;
    if (showLoading) setLoading(true);
    setError("");
    getListing(listingId)
      .then(({ listing: result }) => {
        if (requestId !== latestRequest.current) return;
        setListing(result);
        setQuantity((current) => Math.min(current, Math.max(1, result.quantity)));
        rememberViewedListing(result._id);
      })
      .catch((requestError) => {
        if (requestId === latestRequest.current) setError(requestError.message);
      })
      .finally(() => {
        if (requestId === latestRequest.current) setLoading(false);
      });
  }, [listingId]);

  useEffect(() => {
    setQuantity(1);
    loadListing(true);
    return () => { latestRequest.current += 1; };
  }, [listingId, loadListing]);

  const handleMarketplaceUpdate = useCallback((update) => {
    if (update.listingId === listingId) loadListing();
  }, [listingId, loadListing]);
  const socketConnected = useMarketplaceUpdates(handleMarketplaceUpdate);

  useEffect(() => {
    if (socketConnected) loadListing();
  }, [socketConnected, loadListing]);

  if (loading) return <div className="page-status" role="status">Loading food deal…</div>;
  if (error || !listing) {
    return (
      <div className="page-status page-status-panel" role="alert">
        <h1>Deal unavailable</h1>
        <p>{error || "This food deal could not be found."}</p>
        <Link className="button button-primary" to="/">Back to deals</Link>
      </div>
    );
  }

  const preparedAt = listing.preparedAt || listing.createdAt;
  const allergens = Array.isArray(listing.allergens) ? listing.allergens : [];
  const isAvailable = listing.status === "available" && listing.quantity > 0;

  return (
    <section className="content-page detail-page">
      <div className="detail-top-row">
        <Link className="back-link" to="/">← Back to deals</Link>
        <span className={`live-update-status${socketConnected ? " live-update-connected" : ""}`} role="status">
          {socketConnected ? "Live deal updates connected" : "Connecting to live deal updates…"}
        </span>
      </div>
      <div className="detail-layout">
        <div className="detail-photo">
          <img src={resolveImageUrl(listing.imageUrl)} alt={listing.title} />
          <span className="listing-category">{listing.category}</span>
          {listing.isDonation && <span className="donation-badge">Free donation</span>}
        </div>
        <div className="detail-copy">
          <span className="eyebrow">{listing.sellerName}</span>
          <h1>{listing.title}</h1>
          <p className="detail-description">{listing.description}</p>
          <div className="detail-price-row">
            <strong>{currency.format(listing.price)}</strong>
            {listing.originalPrice > listing.price && (
              <>
                <del>{currency.format(listing.originalPrice)}</del>
                <span>{Math.round((1 - listing.price / listing.originalPrice) * 100)}% off</span>
              </>
            )}
          </div>
          <p className="listing-location detail-location">⌖ {listing.pickupLocation}</p>
          <div className="safety-card">
            <h2>Food safety & pickup</h2>
            <dl>
              <div><dt>Prepared</dt><dd>{formatDateTime(preparedAt)}</dd></div>
              <div><dt>Best before</dt><dd>{formatDateTime(listing.expiryAt)}</dd></div>
              <div>
                <dt>Allergens</dt>
                <dd>{allergens.length ? allergens.join(", ") : "Not specified; ask the seller"}</dd>
              </div>
              <div>
                <dt>Pickup by</dt>
                <dd>{formatDateTime(listing.pickupDeadlineAt || listing.expiryAt)}</dd>
              </div>
            </dl>
            <p className="safety-note">Please confirm ingredients and handling details with the seller when collecting.</p>
          </div>
          <div className="purchase-row">
            <label>
              Quantity
              <input
                type="number"
                min="1"
                max={listing.quantity}
                value={quantity}
                disabled={!isAvailable}
                onChange={(event) => {
                  const nextQuantity = Number(event.target.value);
                  setQuantity(
                    Number.isInteger(nextQuantity)
                      ? Math.min(listing.quantity, Math.max(1, nextQuantity))
                      : 1
                  );
                }}
              />
            </label>
            <span className="stock-note">{listing.quantity} {listing.unit} available</span>
          </div>
          <button
            className="button button-primary detail-order-button"
            disabled={!isAvailable || !listing.seller || user?.role === "seller"}
            onClick={() => navigate(`/checkout/${listing._id}?quantity=${quantity}`)}
          >
            {!isAvailable
              ? "Sold out"
              : !listing.seller
              ? "Seller setup needed"
              : user?.role === "seller"
                ? "Sellers cannot order deals"
                : "Continue to checkout"}
          </button>
          {!user && listing.seller && (
            <p className="form-hint">You can continue after logging in or creating a customer account.</p>
          )}
        </div>
      </div>
    </section>
  );
}
