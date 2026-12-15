import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { resolveImageUrl } from "../api";

export const currency = new Intl.NumberFormat("en-PK", {
  style: "currency",
  currency: "PKR",
  maximumFractionDigits: 0,
});

function formatCountdown(milliseconds) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  if (days) return `${days}d ${hours}h left`;
  if (hours) return `${hours}h ${minutes}m left`;
  return `${minutes}m ${remainingSeconds}s left`;
}

function PickupCountdown({ listing }) {
  const deadline = listing.pickupDeadlineAt || listing.expiryAt;
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!deadline || Number.isNaN(new Date(deadline).getTime())) {
    return <span className="pickup-countdown">Pickup time not listed</span>;
  }
  const remaining = new Date(deadline).getTime() - now;
  return (
    <span className={`pickup-countdown${remaining <= 0 ? " pickup-expired" : ""}`}>
      {remaining > 0 ? `Pickup closes in ${formatCountdown(remaining)}` : "Pickup window ended"}
    </span>
  );
}

export default function ListingCard({ listing }) {
  const discount = listing.originalPrice
    ? Math.max(0, Math.round((1 - listing.price / listing.originalPrice) * 100))
    : 0;
  return (
    <article className="listing-card">
      <Link
        className="listing-card-link"
        to={`/deals/${listing._id}`}
        aria-label={`View ${listing.title}`}
      >
        <div className="listing-image-wrap">
          <img src={resolveImageUrl(listing.imageUrl)} alt={listing.title} loading="lazy" />
          <span className="listing-category">{listing.category}</span>
          {listing.isDonation && <span className="donation-badge">Free donation</span>}
          {discount > 0 && !listing.isDonation && <span className="discount-badge">{discount}% off</span>}
        </div>
        <div className="listing-content">
          <div className="listing-title-row">
            <h3>{listing.title}</h3>
            <span className="listing-quantity">{listing.quantity} {listing.unit}</span>
          </div>
          <p className="listing-description">{listing.description}</p>
          <div className="listing-location">
            <span aria-hidden="true">⌖</span> {listing.pickupLocation}
          </div>
          <div className="listing-footer">
            <div>
              <strong>{currency.format(listing.price)}</strong>
              {listing.originalPrice > listing.price && (
                <del>{currency.format(listing.originalPrice)}</del>
              )}
            </div>
            <span className="seller-name">{listing.sellerName}</span>
          </div>
          <PickupCountdown listing={listing} />
        </div>
      </Link>
    </article>
  );
}
