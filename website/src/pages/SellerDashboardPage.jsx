import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  downloadSellerOrdersCsv,
  getSellerListings,
  getSellerOrders,
  markListingAsDonation,
  resolveImageUrl,
  verifyPickupCode,
} from "../api";
import { currency } from "../components/ListingCard";

const orderStatus = {
  confirmed: "Awaiting pickup",
  cancelled: "Cancelled",
  collected: "Collected",
};

export default function SellerDashboardPage() {
  const [listings, setListings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [pickupCode, setPickupCode] = useState("");
  const [csvDate, setCsvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyListing, setBusyListing] = useState("");
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadDashboard = useCallback(() => {
    setLoading(true);
    setError("");
    return Promise.all([getSellerListings(), getSellerOrders()])
      .then(([listingResult, orderResult]) => {
        setListings(listingResult.listings);
        setOrders(orderResult.orders);
      })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function submitPickupCode(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { order } = await verifyPickupCode(pickupCode);
      setNotice(`Pickup confirmed for ${order.listingTitle}.`);
      setPickupCode("");
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDonation(listing) {
    if (!window.confirm(`Mark “${listing.title}” as a free community donation?`)) return;
    setBusyListing(listing._id);
    setError("");
    setNotice("");
    try {
      await markListingAsDonation(listing._id);
      setNotice("Listing marked as a free donation.");
      await loadDashboard();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyListing("");
    }
  }

  async function exportOrders() {
    setExporting(true);
    setError("");
    setNotice("");
    try {
      await downloadSellerOrdersCsv(csvDate);
      setNotice(`Daily orders exported for ${csvDate}.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="content-page">
      <div className="page-heading seller-page-heading">
        <div><span className="eyebrow">YOUR MARKETPLACE</span><h1>Seller Dashboard</h1>
          <p>Manage your food deals and confirm customer pickups.</p></div>
        <Link className="button button-primary" to="/seller/listings/new">Add a listing <span aria-hidden="true">＋</span></Link>
      </div>
      {error && <div className="inline-message error-message" role="alert">{error}</div>}
      {notice && <div className="inline-message success-message" role="status">{notice}</div>}

      <form className="verify-code-card" onSubmit={submitPickupCode}>
        <div><span className="eyebrow">CUSTOMER PICKUP</span><h2>Verify a pickup code</h2>
          <p>Enter the six-digit code shown in the customer’s order confirmation.</p></div>
        <label>
          <span className="visually-hidden">Six-digit pickup code</span>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength="6"
            pattern="[0-9]{6}"
            value={pickupCode}
            onChange={(event) => setPickupCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            required
          />
        </label>
        <button className="button button-primary" disabled={busy || pickupCode.length !== 6}>
          {busy ? "Verifying…" : "Verify pickup"}
        </button>
      </form>

      {loading ? (
        <div className="page-status" role="status">Loading your seller dashboard…</div>
      ) : (
        <>
          <div className="dashboard-section-heading"><h2>Your listings</h2><span>{listings.length} total</span></div>
          {listings.length ? (
            <div className="seller-listing-grid">
              {listings.map((listing) => (
                <article className="seller-listing-card" key={listing._id}>
                  <img src={resolveImageUrl(listing.imageUrl)} alt="" />
                  <div><span className="listing-category-text">{listing.category}</span>
                    <h3>{listing.title}</h3>
                    <p>{listing.quantity} {listing.unit} · {listing.isDonation ? "Free donation" : currency.format(listing.price)}</p>
                    <span className={`order-status status-${listing.status}`}>{listing.status}</span>
                    {listing.isDonation && <span className="order-status donation-status">Donation</span>}
                    <Link to={`/seller/listings/${listing._id}/edit`}>Edit listing</Link>
                    {listing.status === "available" && listing.quantity > 0 && !listing.isDonation && (
                      <button
                        className="button button-text button-small"
                        disabled={busyListing === listing._id}
                        onClick={() => handleDonation(listing)}
                      >
                        {busyListing === listing._id ? "Updating…" : "Donate leftover"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state page-empty"><h3>No listings yet</h3>
              <p>Add your first surplus-food deal to reach local customers.</p>
              <Link className="button button-primary" to="/seller/listings/new">Create a listing</Link>
            </div>
          )}

          <div className="dashboard-section-heading dashboard-orders-heading">
            <h2>Recent orders</h2>
            <div className="seller-export-control">
              <label>Export day
                <input type="date" value={csvDate} onChange={(event) => setCsvDate(event.target.value)} />
              </label>
              <button className="button button-outline button-small" disabled={exporting || !csvDate} onClick={exportOrders}>
                {exporting ? "Exporting…" : "Download CSV"}
              </button>
              <span>{orders.length} total</span>
            </div>
          </div>
          {orders.length ? (
            <div className="seller-orders-table-wrap">
              <table className="seller-orders-table">
                <thead><tr><th>Deal</th><th>Quantity</th><th>Pickup code</th><th>Total</th><th>Status</th></tr></thead>
                <tbody>{orders.map((order) => (
                  <tr key={order._id}>
                    <td>{order.listingTitle}</td>
                    <td>{order.quantity}</td>
                    <td>{order.status === "confirmed" ? order.pickupCode : "—"}</td>
                    <td>{currency.format(order.unitPrice * order.quantity)}</td>
                    <td><span className={`order-status status-${order.status}`}>{orderStatus[order.status]}</span></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <p className="empty-inline">Orders for your listings will appear here.</p>}
        </>
      )}
    </section>
  );
}
