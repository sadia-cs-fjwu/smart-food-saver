import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { cancelOrder, downloadOrderReceipt, getMyOrders, resolveImageUrl } from "../api";
import { currency } from "../components/ListingCard";
import { formatDateTime } from "../utils/dates";

const orderStatus = {
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  collected: "Collected",
};

export default function MyOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyOrder, setBusyOrder] = useState("");
  const [busyReceipt, setBusyReceipt] = useState("");

  const loadOrders = useCallback(() => {
    setLoading(true);
    setError("");
    return getMyOrders()
      .then(({ orders: results }) => setOrders(results))
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function handleCancel(order) {
    const confirmed = window.confirm(
      `Cancel the order for ${order.listingTitle}? The reserved quantity will be returned to the listing.`
    );
    if (!confirmed) return;

    setBusyOrder(order._id);
    setError("");
    setNotice("");
    try {
      await cancelOrder(order._id);
      setNotice("Order cancelled. The food quantity is available again.");
      await loadOrders();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyOrder("");
    }
  }

  async function handleReceipt(order) {
    setBusyReceipt(order._id);
    setError("");
    try {
      await downloadOrderReceipt(order._id);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyReceipt("");
    }
  }

  return (
    <section className="content-page">
      <div className="page-heading">
        <span className="eyebrow">YOUR PICKUPS</span>
        <h1>My Orders</h1>
        <p>Keep track of your reserved food and pickup codes.</p>
      </div>
      {error && <div className="inline-message error-message" role="alert">{error}</div>}
      {notice && <div className="inline-message success-message" role="status">{notice}</div>}
      {loading ? (
        <div className="page-status" role="status">Loading your orders…</div>
      ) : orders.length ? (
        <div className="order-list">
          {orders.map((order) => (
            <article className="order-card" key={order._id}>
              <img src={resolveImageUrl(order.imageUrl)} alt="" />
              <div className="order-card-main">
                <div className="order-heading-row">
                  <div><h2>{order.listingTitle}</h2><p>Placed {formatDateTime(order.createdAt)}</p></div>
                  <span className={`order-status status-${order.status}`}>{orderStatus[order.status] || order.status}</span>
                </div>
                <div className="order-meta">
                  <span>{order.quantity} × {currency.format(order.unitPrice)}</span>
                  <strong>{currency.format(order.quantity * order.unitPrice)} at pickup</strong>
                  <span>⌖ {order.pickupLocation}</span>
                </div>
                {order.status === "confirmed" && (
                  <div className="order-active-row">
                    <span>Pickup code <strong>{order.pickupCode}</strong></span>
                    <button
                      className="button button-outline button-small"
                      onClick={() => handleCancel(order)}
                      disabled={busyOrder === order._id}
                    >
                      {busyOrder === order._id ? "Cancelling…" : "Cancel order"}
                    </button>
                  </div>
                )}
                <div className="order-receipt-row">
                  <button
                    className="button button-outline button-small"
                    onClick={() => handleReceipt(order)}
                    disabled={busyReceipt === order._id}
                  >
                    {busyReceipt === order._id ? "Preparing receipt…" : "Download PDF receipt"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state page-empty">
          <span aria-hidden="true">🧺</span>
          <h2>No orders yet</h2>
          <p>When you reserve a deal, it will appear here.</p>
          <Link className="button button-primary" to="/">Browse deals</Link>
        </div>
      )}
    </section>
  );
}
