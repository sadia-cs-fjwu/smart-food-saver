const http = require("http");
const { Server } = require("socket.io");
const app = require("./app");

const server = http.createServer(app);
const clientOrigin =
  process.env.CLIENT_ORIGIN ||
  (process.env.NODE_ENV === "production" ? "" : "http://localhost:5173");
const io = new Server(
  server,
  clientOrigin ? { cors: { origin: clientOrigin, credentials: true } } : {}
);

app.set("io", io);

module.exports = { server, io };
