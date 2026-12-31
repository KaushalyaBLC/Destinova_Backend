const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");

const config = require("./Util/config");
const { disconnectDB } = require("./Util/connectDB");
const { apiLimiter } = require("./Middleware/rateLimits");
const { notFound, errorHandler } = require("./Middleware/errorHandler");
const novaRoute = require("./Routes/novaRoute");
const crystalRoute = require("./Routes/crystalRoute");

const app = express();

// Behind one proxy (Vercel / Fly): use X-Forwarded-For for req.ip and rate limits
app.set("trust proxy", 1);
app.disable("x-powered-by");

// Middleware
app.use(helmet());
app.use(cors({ origin: config.corsOrigins }));
app.use(express.json({ limit: "100kb" }));

// Health checks (no database or rate limit needed)
app.get("/", (req, res) => {
  res.status(200).json({ name: "destinova-backend", status: "ok" });
});
app.get("/health", (req, res) => {
  const database = mongoose.connection.readyState === 1 ? "connected" : "disconnected";
  res.status(200).json({ status: "ok", database });
});

// Routes
app.use("/nova", apiLimiter, novaRoute);
app.use("/crystal", apiLimiter, crystalRoute);

// 404 and error handling (must be registered last)
app.use(notFound);
app.use(errorHandler);

// Listen only when run directly (node index.js: local dev, Docker, Fly).
// On Vercel the exported app is used as a serverless function.
if (require.main === module) {
  const server = app.listen(config.port, () => {
    console.log(`Server is running on http://localhost:${config.port}`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDB().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

module.exports = app;
