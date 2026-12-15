function publishListingEvent(req, eventName, listing, additionalData = {}) {
  const io = req.app.get("io");
  if (!io) {
    console.error("Could not publish a live listing update: Socket.IO is not attached to the server.");
    return;
  }

  io.emit(eventName, {
    listingId: String(listing._id),
    quantity: listing.quantity,
    status: listing.status,
    price: listing.price,
    originalPrice: listing.originalPrice,
    isDonation: Boolean(listing.isDonation),
    updatedAt: new Date().toISOString(),
    ...additionalData,
  });
}

module.exports = { publishListingEvent };
