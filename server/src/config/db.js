const mongoose = require("mongoose");

const DEFAULT_MONGODB_URI =
  "mongodb://127.0.0.1:27017/smartfoodsaver";

function getMongoUri() {
  const configuredUri = process.env.MONGODB_URI?.trim();
  if (process.env.NODE_ENV === "production" && !configuredUri) {
    throw new Error("MONGODB_URI must be set in production.");
  }
  const uri = configuredUri || DEFAULT_MONGODB_URI;
  return uri.replace(
    /^(mongodb:\/\/)localhost(?=[:/]|$)/i,
    (match, protocol) => `${protocol}127.0.0.1`
  );
}

async function connectToDatabase() {
  await mongoose.connect(getMongoUri());
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
}

module.exports = { connectToDatabase, getMongoUri };
