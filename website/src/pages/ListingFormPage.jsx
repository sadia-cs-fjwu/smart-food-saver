import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getSellerListing, resolveImageUrl, saveListing } from "../api";
import { toLocalDateTimeInput } from "../utils/dates";

function newListingValues() {
  return {
    title: "",
    description: "",
    category: "Meals",
    price: "",
    originalPrice: "",
    quantity: "1",
    unit: "serving",
    pickupLocation: "",
    allergens: "",
    preparedAt: toLocalDateTimeInput(new Date()),
    expiryAt: toLocalDateTimeInput(new Date(Date.now() + 24 * 60 * 60 * 1000)),
    pickupDeadlineAt: toLocalDateTimeInput(new Date(Date.now() + 12 * 60 * 60 * 1000)),
  };
}

export default function ListingFormPage() {
  const { listingId } = useParams();
  const navigate = useNavigate();
  const isEditing = Boolean(listingId);
  const [values, setValues] = useState(newListingValues);
  const [photo, setPhoto] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [loading, setLoading] = useState(isEditing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isEditing) return undefined;
    getSellerListing(listingId)
      .then(({ listing }) => {
        setValues({
          title: listing.title,
          description: listing.description,
          category: listing.category,
          price: String(listing.price),
          originalPrice: String(listing.originalPrice),
          quantity: String(Math.max(1, listing.quantity)),
          unit: listing.unit,
          pickupLocation: listing.pickupLocation,
          allergens: (listing.allergens || []).join(", "),
          preparedAt: toLocalDateTimeInput(listing.preparedAt || listing.createdAt),
          expiryAt: toLocalDateTimeInput(listing.expiryAt),
          pickupDeadlineAt: toLocalDateTimeInput(listing.pickupDeadlineAt || listing.expiryAt),
          imageUrl: listing.imageUrl,
        });
        setPreviewUrl(listing.imageUrl);
      })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [isEditing, listingId]);

  useEffect(() => {
    if (!photo) return undefined;
    const objectUrl = URL.createObjectURL(photo);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo]);

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function submitListing(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const formData = new FormData();
    Object.entries(values).forEach(([key, value]) => formData.append(key, value));
    if (photo) formData.append("image", photo);
    try {
      await saveListing(formData, listingId);
      navigate("/seller", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="page-status" role="status">Loading your listing…</div>;
  if (error && isEditing && !values.title) {
    return <div className="page-status page-status-panel" role="alert"><h1>Listing unavailable</h1>
      <p>{error}</p><Link className="button button-primary" to="/seller">Back to dashboard</Link></div>;
  }

  return (
    <section className="content-page listing-form-page">
      <Link className="back-link" to="/seller">← Seller dashboard</Link>
      <div className="page-heading"><span className="eyebrow">SHARE SURPLUS FOOD</span>
        <h1>{isEditing ? "Edit listing" : "Add a food listing"}</h1>
        <p>Give customers the details they need to collect fresh, safe food.</p>
      </div>
      {error && <div className="inline-message error-message" role="alert">{error}</div>}
      <form className="listing-form" onSubmit={submitListing}>
        <div className="listing-form-grid">
          <label className="form-field">Food title
            <input name="title" value={values.title} onChange={updateField} maxLength="120" required />
          </label>
          <label className="form-field">Category
            <select name="category" value={values.category} onChange={updateField} required>
              {["Bakery", "Meals", "Produce", "Dairy", "Desserts"].map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <label className="form-field form-field-wide">Description
            <textarea name="description" value={values.description} onChange={updateField} maxLength="600" rows="4" required />
          </label>
          <label className="form-field">Deal price (PKR)
            <input name="price" type="number" min="0" step="1" value={values.price} onChange={updateField} required />
          </label>
          <label className="form-field">Original price (PKR)
            <input name="originalPrice" type="number" min="0" step="1" value={values.originalPrice} onChange={updateField} required />
          </label>
          <label className="form-field">Available quantity
            <input name="quantity" type="number" min="1" step="1" value={values.quantity} onChange={updateField} required />
          </label>
          <label className="form-field">Unit (e.g. box, serving)
            <input name="unit" value={values.unit} onChange={updateField} maxLength="30" required />
          </label>
          <label className="form-field form-field-wide">Pickup location
            <input name="pickupLocation" value={values.pickupLocation} onChange={updateField} required />
          </label>
          <label className="form-field">Prepared at
            <input name="preparedAt" type="datetime-local" value={values.preparedAt} onChange={updateField} required />
          </label>
          <label className="form-field">Best before
            <input name="expiryAt" type="datetime-local" value={values.expiryAt} onChange={updateField} required />
          </label>
          <label className="form-field">Pickup deadline
            <input name="pickupDeadlineAt" type="datetime-local" value={values.pickupDeadlineAt} onChange={updateField} required />
          </label>
          <label className="form-field form-field-wide">Allergens
            <input name="allergens" value={values.allergens} onChange={updateField} placeholder="Comma-separated, e.g. dairy, gluten" />
          </label>
          <label className="form-field form-field-wide">Food photo (JPG, PNG, WebP; max 5 MB)
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => setPhoto(event.target.files?.[0] || null)}
              required={!isEditing && !values.imageUrl}
            />
          </label>
        </div>
        {previewUrl && <div className="listing-photo-preview"><img src={resolveImageUrl(previewUrl)} alt="Listing preview" /></div>}
        <div className="form-actions">
          <Link className="button button-outline" to="/seller">Cancel</Link>
          <button className="button button-primary" disabled={busy}>
            {busy ? "Saving listing…" : isEditing ? "Save changes" : "Publish listing"}
          </button>
        </div>
      </form>
    </section>
  );
}
