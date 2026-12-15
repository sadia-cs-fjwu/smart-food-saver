import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { downloadOrderReceipt, getOrder } from "../api";
import { currency } from "../components/ListingCard";

export default function OrderConfirmationPage() {
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [receiptError, setReceiptError] = useState("");

  useEffect(() => {
    getOrder(orderId)
      .then(({ order: result }) => setOrder(result))
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [orderId]);

  async function handleReceipt() {
    setReceiptBusy(true);
    setReceiptError("");
    try {
      await downloadOrderReceipt(orderId);
    } catch (requestError) {
      setReceiptError(requestError.message);
    } finally {
      setReceiptBusy(false);
    }
  }

  if (loading) return <div className="page-status" role="status">Loading your order…</div>;
  if (error || !order) {
    return (
      <div className="page-status page-status-panel" role="alert">
        <h1>Order not found</h1><p>{error || "This order is not available."}</p>
        <Link className="button button-primary" to="/">Browse deals</Link>
      </div>
    );
  }

  return (
    <section className="content-page confirmation-page">
      <div className="confirmation-card">
        <span className="confirmation-check" aria-hidden="true">✓</span>
        <span className="eyebrow">YOUR FOOD IS RESERVED</span>
        <h1>Order confirmed</h1>
        <p>Show this pickup code to the seller when you collect your order.</p>
        <div className="pickup-code" aria-label={`Pickup code ${order.pickupCode}`}>
          {order.pickupCode}
        </div>
        <div className="confirmation-summary">
          <strong>{order.listingTitle}</strong>
          <span>{order.quantity} × {currency.format(order.unitPrice)}</span>
          <span>{order.unitPrice === 0 ? "Free donation — no payment due" : `Pay ${currency.format(order.quantity * order.unitPrice)} at pickup`}</span>
          <span>⌖ {order.pickupLocation}</span>
        </div>
        {receiptError && <div className="inline-message error-message" role="alert">{receiptError}</div>}
        <div className="confirmation-actions">
          <button className="button button-outline" disabled={receiptBusy} onClick={handleReceipt}>
            {receiptBusy ? "Preparing receipt…" : "Download PDF receipt"}
          </button>
          <Link className="button button-primary" to="/orders">View my orders</Link>
          <Link className="button button-outline" to="/">Browse more deals</Link>
        </div>
      </div>
    </section>
  );
}
