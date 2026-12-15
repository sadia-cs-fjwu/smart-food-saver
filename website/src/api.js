const API_URL = import.meta.env.VITE_API_URL || "/api";
const API_ORIGIN = /^https?:\/\//i.test(API_URL)
  ? API_URL.replace(/\/api\/?$/, "")
  : "";

export function resolveImageUrl(imageUrl) {
  if (typeof imageUrl === "string" && imageUrl.startsWith("/")) {
    return `${API_ORIGIN}${imageUrl}`;
  }
  return imageUrl;
}

export async function apiRequest(path, options = {}) {
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: "include",
      headers: {
        ...(!isFormData ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Could not reach the API. Check that the server is running and try again.");
    }
    throw error;
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const requestError = new Error(
      payload.message || "Request failed. Please try again."
    );
    requestError.status = response.status;
    throw requestError;
  }
  return payload;
}

export function getListings(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, value);
    }
  });
  const query = params.toString();
  return apiRequest(`/listings${query ? `?${query}` : ""}`);
}

export function getListing(id) {
  return apiRequest(`/listings/${encodeURIComponent(id)}`);
}

export function getSellerListings() {
  return apiRequest("/listings/mine");
}

export function getSellerListing(id) {
  return apiRequest(`/listings/mine/${encodeURIComponent(id)}`);
}

export function saveListing(formData, id) {
  return apiRequest(id ? `/listings/${encodeURIComponent(id)}` : "/listings", {
    method: id ? "PATCH" : "POST",
    body: formData,
  });
}

export function getMyOrders() {
  return apiRequest("/orders/mine");
}

export function getOrderCategoryHistory() {
  return apiRequest("/orders/mine/categories");
}

export function getOrder(id) {
  return apiRequest(`/orders/${encodeURIComponent(id)}`);
}

export function placeOrder(listingId, quantity) {
  return apiRequest("/orders", {
    method: "POST",
    body: JSON.stringify({ listingId, quantity }),
  });
}

export function cancelOrder(id) {
  return apiRequest(`/orders/${encodeURIComponent(id)}/cancel`, {
    method: "POST",
  });
}

export function getSellerOrders() {
  return apiRequest("/orders/seller");
}

export function verifyPickupCode(pickupCode) {
  return apiRequest("/orders/verify", {
    method: "POST",
    body: JSON.stringify({ pickupCode }),
  });
}

export function markListingAsDonation(id) {
  return apiRequest(`/listings/${encodeURIComponent(id)}/donation`, {
    method: "POST",
  });
}

export function getSearchResults(query) {
  return apiRequest(`/search?q=${encodeURIComponent(query)}`);
}

export function getAdminSummary() {
  return apiRequest("/admin/summary");
}

export function getAdminUsers() {
  return apiRequest("/admin/users");
}

export function updateAdminUser(id, changes) {
  return apiRequest(`/admin/users/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

export function getAdminListings() {
  return apiRequest("/admin/listings");
}

export function updateAdminListing(id, changes) {
  return apiRequest(`/admin/listings/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

export function getAdminOrders() {
  return apiRequest("/admin/orders");
}

export function updateAdminOrderStatus(id, status) {
  return apiRequest(`/admin/orders/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function runSiteCrawler() {
  return apiRequest("/admin/crawler/run", { method: "POST" });
}

async function downloadFile(path, filename) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, { credentials: "include" });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Could not reach the API. Check that the server is running and try again.");
    }
    throw error;
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || "The file could not be downloaded.");
  }

  const file = await response.blob();
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadOrderReceipt(orderId) {
  return downloadFile(
    `/orders/${encodeURIComponent(orderId)}/receipt.pdf`,
    `smart-food-saver-receipt-${orderId}.pdf`
  );
}

export function downloadSellerOrdersCsv(date) {
  return downloadFile(
    `/orders/seller/export.csv?date=${encodeURIComponent(date)}`,
    `smart-food-saver-orders-${date}.csv`
  );
}

export function getCurrentUser() {
  return apiRequest("/auth/me");
}

export function authenticate(path, values) {
  return apiRequest(`/auth/${path}`, {
    method: "POST",
    body: JSON.stringify(values),
  });
}

export function logout() {
  return apiRequest("/auth/logout", { method: "POST" });
}
