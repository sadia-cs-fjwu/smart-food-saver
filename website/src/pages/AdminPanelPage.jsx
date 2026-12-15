import { useCallback, useEffect, useRef, useState } from "react";
import Chart from "chart.js/auto";
import {
  getAdminListings,
  getAdminOrders,
  getAdminSummary,
  getAdminUsers,
  runSiteCrawler,
  updateAdminListing,
  updateAdminOrderStatus,
  updateAdminUser,
} from "../api";
import { currency } from "../components/ListingCard";

function AdminListingRow({ listing, busy, onUpdate }) {
  const [status, setStatus] = useState(listing.status);
  const [quantity, setQuantity] = useState(String(listing.quantity));
  const [donation, setDonation] = useState(listing.isDonation);

  useEffect(() => {
    setStatus(listing.status);
    setQuantity(String(listing.quantity));
    setDonation(listing.isDonation);
  }, [listing]);

  function submit(event) {
    event.preventDefault();
    const parsedQuantity = Number(quantity);
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) return;
    onUpdate(listing._id, { status, quantity: parsedQuantity });
  }

  return (
    <tr>
      <td><strong>{listing.title}</strong><small>{listing.sellerName} · {listing.category}</small></td>
      <td>{currency.format(listing.price)}{donation && <small>Donation</small>}</td>
      <td>
        <form className="admin-inline-form" onSubmit={submit}>
          <select
            aria-label={`Status for ${listing.title}`}
            value={status}
            onChange={(event) => {
              const nextStatus = event.target.value;
              setStatus(nextStatus);
              if (nextStatus === "sold") setQuantity("0");
            }}
          >
            <option value="available">Available</option>
            <option value="reserved">Reserved</option>
            <option value="sold">Sold</option>
            <option value="expired">Expired</option>
          </select>
          <input
            aria-label={`Quantity for ${listing.title}`}
            type="number"
            min="0"
            step="1"
            required
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
          <button className="button button-outline button-small" disabled={busy}>Save</button>
        </form>
        {listing.status === "available" && listing.quantity > 0 && (
          <button
            className="button button-text button-small"
            disabled={busy}
            onClick={() => onUpdate(listing._id, { isDonation: !donation })}
          >
            {donation ? "Restore price" : "Mark donation"}
          </button>
        )}
      </td>
    </tr>
  );
}

export default function AdminPanelPage() {
  const [summary, setSummary] = useState(null);
  const [users, setUsers] = useState([]);
  const [listings, setListings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const chartCanvas = useRef(null);

  const loadPanel = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [summaryResult, userResult, listingResult, orderResult] = await Promise.all([
        getAdminSummary(),
        getAdminUsers(),
        getAdminListings(),
        getAdminOrders(),
      ]);
      setSummary(summaryResult);
      setUsers(userResult.users);
      setListings(listingResult.listings);
      setOrders(orderResult.orders);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPanel();
  }, [loadPanel]);

  useEffect(() => {
    if (!chartCanvas.current || !summary?.chart) return undefined;
    const chart = new Chart(chartCanvas.current, {
      data: {
        labels: summary.chart.map((day) => day.date),
        datasets: [
          {
            type: "bar",
            label: "Food saved (items)",
            data: summary.chart.map((day) => day.foodSaved),
            backgroundColor: "rgba(60, 113, 70, 0.72)",
            borderRadius: 5,
            yAxisID: "food",
          },
          {
            type: "line",
            label: "Money saved (PKR)",
            data: summary.chart.map((day) => day.moneySaved),
            borderColor: "#c27a34",
            backgroundColor: "#c27a34",
            tension: 0.3,
            yAxisID: "money",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        scales: {
          food: { beginAtZero: true, position: "left", title: { display: true, text: "Items" } },
          money: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, title: { display: true, text: "PKR" } },
        },
      },
    });
    return () => chart.destroy();
  }, [summary]);

  async function performAction(key, action, successMessage) {
    setBusyAction(key);
    setError("");
    setNotice("");
    try {
      const result = await action();
      setNotice(typeof successMessage === "function" ? successMessage(result) : successMessage);
      await loadPanel();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyAction("");
    }
  }

  async function updateUser(user, changes) {
    const detail = changes.role ? `change ${user.name}'s role to ${changes.role}` : `${changes.isActive ? "enable" : "disable"} ${user.name}'s account`;
    if (!window.confirm(`Are you sure you want to ${detail}?`)) return;
    await performAction(
      `user-${user._id}`,
      () => updateAdminUser(user._id, changes),
      "User account updated."
    );
  }

  function updateListing(id, changes) {
    return performAction(
      `listing-${id}`,
      () => updateAdminListing(id, changes),
      "Listing updated."
    );
  }

  async function changeOrderStatus(order, status) {
    const action = status === "cancelled" ? "cancel and restore its listing quantity" : "mark as collected";
    if (!window.confirm(`Are you sure you want to ${action} for order ${order._id}?`)) return;
    await performAction(
      `order-${order._id}`,
      () => updateAdminOrderStatus(order._id, status),
      `Order ${status}.`
    );
  }

  function crawlSite() {
    return performAction(
      "crawler",
      runSiteCrawler,
      (result) => `Crawl complete: ${result.pages} pages, ${result.listings} listings, ${result.terms} indexed terms.`
    );
  }

  return (
    <section className="content-page admin-page">
      <div className="page-heading admin-page-heading">
        <div><span className="eyebrow">MARKETPLACE OPERATIONS</span><h1>Admin Panel</h1>
          <p>Manage accounts, listings, orders, and the local deal search index.</p></div>
        <button className="button button-primary" disabled={busyAction === "crawler"} onClick={crawlSite}>
          {busyAction === "crawler" ? "Crawling…" : "Run website crawler"}
        </button>
      </div>
      {error && <div className="inline-message error-message" role="alert">{error}</div>}
      {notice && <div className="inline-message success-message" role="status">{notice}</div>}

      {loading ? (
        <div className="page-status" role="status">Loading administration data…</div>
      ) : summary ? (
        <>
          <div className="admin-stat-grid">
            <article><span>Users</span><strong>{summary.summary.users}</strong></article>
            <article><span>Available listings</span><strong>{summary.summary.listings}</strong></article>
            <article><span>Orders</span><strong>{summary.summary.orders}</strong></article>
            <article><span>Active donations</span><strong>{summary.summary.donations}</strong></article>
          </div>

          <section className="admin-section">
            <div className="dashboard-section-heading"><h2>Food and money saved</h2><span>Collected orders · last 7 days (UTC)</span></div>
            <div className="admin-chart-wrap"><canvas ref={chartCanvas} aria-label="Food and money saved over the last seven days" role="img" /></div>
          </section>

          <section className="admin-section">
            <div className="dashboard-section-heading"><h2>Users</h2><span>{users.length} shown</span></div>
            <div className="admin-table-wrap">
              <table className="seller-orders-table admin-table">
                <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Account</th><th>Actions</th></tr></thead>
                <tbody>{users.map((user) => (
                  <tr key={user._id}>
                    <td>{user.name}</td><td>{user.email}</td>
                    <td>
                      <select
                        aria-label={`Role for ${user.name}`}
                        value={user.role}
                        disabled={busyAction === `user-${user._id}`}
                        onChange={(event) => updateUser(user, { role: event.target.value })}
                      >
                        <option value="customer">Customer</option><option value="seller">Seller</option><option value="admin">Admin</option>
                      </select>
                    </td>
                    <td>{user.isActive ? "Active" : "Disabled"}</td>
                    <td><button
                      className="button button-outline button-small"
                      disabled={busyAction === `user-${user._id}`}
                      onClick={() => updateUser(user, { isActive: !user.isActive })}
                    >{user.isActive ? "Disable" : "Enable"}</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>

          <section className="admin-section">
            <div className="dashboard-section-heading"><h2>Listings</h2><span>{listings.length} shown</span></div>
            <div className="admin-table-wrap">
              <table className="seller-orders-table admin-table">
                <thead><tr><th>Deal</th><th>Price</th><th>Inventory and status</th></tr></thead>
                <tbody>{listings.map((listing) => (
                  <AdminListingRow
                    key={listing._id}
                    listing={listing}
                    busy={busyAction === `listing-${listing._id}`}
                    onUpdate={updateListing}
                  />
                ))}</tbody>
              </table>
            </div>
          </section>

          <section className="admin-section">
            <div className="dashboard-section-heading"><h2>Orders</h2><span>{orders.length} shown</span></div>
            <div className="admin-table-wrap">
              <table className="seller-orders-table admin-table">
                <thead><tr><th>Deal</th><th>Customer</th><th>Seller</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>{orders.map((order) => (
                  <tr key={order._id}>
                    <td>{order.listingTitle}<small>{order.quantity} item(s) · {new Date(order.createdAt).toLocaleDateString()}</small></td>
                    <td>{order.customer?.email || String(order.customer)}</td>
                    <td>{order.seller?.name || String(order.seller)}</td>
                    <td>{currency.format(order.quantity * order.unitPrice)}</td>
                    <td><span className={`order-status status-${order.status}`}>{order.status}</span></td>
                    <td>{order.status === "confirmed" ? (
                      <div className="admin-order-actions">
                        <button className="button button-outline button-small" disabled={busyAction === `order-${order._id}`} onClick={() => changeOrderStatus(order, "collected")}>Collected</button>
                        <button className="button button-text button-small" disabled={busyAction === `order-${order._id}`} onClick={() => changeOrderStatus(order, "cancelled")}>Cancel</button>
                      </div>
                    ) : "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <div className="empty-state">Administration data is not available.</div>
      )}
    </section>
  );
}
