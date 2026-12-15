import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { getListing, placeOrder, resolveImageUrl } from "../api";
import { currency } from "../components/ListingCard";

export default function CheckoutPage() {
  const { listingId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialQuantity = Number(searchParams.get("quantity")) || 1;
  const [listing, setListing] = useState(null);
  const [quantity, setQuantity] = useState(initialQuantity);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getListing(listingId)
      .then(({ listing: result }) => {
        setListing(result);
        setQuantity(Math.min(initialQuantity, result.quantity));
      })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [listingId]);

  async function submitOrder(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const { order } = await placeOrder(listing._id, quantity);
      navigate(`/confirmation/${order._id}`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="page-status" role="status">Preparing checkout…</div>;
  if (!listing) {
    return (
      <div className="page-status page-status-panel" role="alert">
        <h1>Checkout unavailable</h1><p>{error || "This deal is no longer available."}</p>
        <Link className="button button-primary" to="/">Browse deals</Link>
      </div>
    );
  }

  return (
    <section className="content-page checkout-page">
      <Link className="back-link" to={`/deals/${listing._id}`}>← Back to deal</Link>
      <div className="page-heading">
        <span className="eyebrow">ONE LAST STEP</span>
        <h1>Checkout</h1>
        <p>Pay the seller when you pick up your food. No online payment is collected.</p>
      </div>
      {error && <div className="inline-message error-message" role="alert">{error}</div>}
      <form className="checkout-card" onSubmit={submitOrder}>
        <div className="checkout-listing">
          <img src={resolveImageUrl(listing.imageUrl)} alt="" />
          <div><h2>{listing.title}</h2><p>{listing.sellerName} · {listing.pickupLocation}</p></div>
        </div>
        <label className="form-field">
          Quantity ({listing.unit})
          <input
            type="number"
            min="1"
            max={listing.quantity}
            value={quantity}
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
        <div className="checkout-total">
          <span>Due at pickup</span>
          <strong>{currency.format(listing.price * quantity)}</strong>
        </div>
        <p className="form-hint">Your order reserves this quantity. You can cancel it from My Orders before pickup.</p>
        <button className="button button-primary" type="submit" disabled={busy || quantity > listing.quantity}>
          {busy ? "Reserving your food…" : "Confirm — pay at pickup"}
        </button>
      </form>
    </section>
  );
}
