const express = require("express");
const cors = require("cors");
const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const fs = require("fs");
const path = require("path");
const { getMongoUri } = require("./config/db");
const authRoutes = require("./routes/auth");
const listingRoutes = require("./routes/listings");
const orderRoutes = require("./routes/orders");
const searchRoutes = require("./routes/search");
const adminRoutes = require("./routes/admin");
const crawlRoutes = require("./routes/crawl");

const app = express();
const mongoUrl = getMongoUri();
const websiteBuildPath = path.resolve(__dirname, "../../website/dist");
const sessionSecret = process.env.SESSION_SECRET;

app.disable("x-powered-by");
if (process.env.NODE_ENV === "production" && !sessionSecret) {
  throw new Error("SESSION_SECRET must be set in production.");
}
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);

const clientOrigin =
  process.env.CLIENT_ORIGIN ||
  (process.env.NODE_ENV === "production" ? "" : "http://localhost:5173");
if (clientOrigin) {
  app.use(cors({ origin: clientOrigin, credentials: true }));
}
app.use(express.json({ limit: "20kb" }));
app.use(
  session({
    name: "smartfoodsaver.sid",
    secret: sessionSecret || "development-only-change-me",
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl, collectionName: "sessions" }),
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
  })
);

app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/listings", listingRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/admin", adminRoutes);
app.use("/crawl", crawlRoutes);

if (fs.existsSync(websiteBuildPath)) {
  app.use(express.static(websiteBuildPath, { index: false }));
  app.get("*", (req, res, next) => {
    if (
      req.path === "/api" ||
      req.path.startsWith("/api/") ||
      req.path === "/crawl" ||
      req.path.startsWith("/crawl/") ||
      req.path === "/socket.io" ||
      req.path.startsWith("/socket.io/") ||
      path.extname(req.path)
    ) {
      return next();
    }
    return res.sendFile(path.join(websiteBuildPath, "index.html"), (error) => {
      if (error) next(error);
    });
  });
}

app.use((req, res) => {
  res.status(404).json({ message: "That page or API endpoint could not be found." });
});

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Request body must contain valid JSON." });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ message: "Request body must be 20 KB or smaller." });
  }
  return res.status(500).json({
    message: "Something went wrong. Please try again in a moment.",
  });
});

module.exports = app;
