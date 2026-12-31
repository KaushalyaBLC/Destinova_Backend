require("dotenv").config();

// All environment configuration lives here, read once at startup.
const DEFAULT_CORS_ORIGINS = [
  "https://destinova.project.chamathkaushalya.com",
  "https://destinova-frontend.vercel.app",
  "http://localhost:5173",
];

const parseList = (value) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const config = {
  env: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGO_URI,
  aiGatewayApiKey: process.env.AI_GATEWAY_API_KEY,
  aiModel: process.env.AI_MODEL || "google/gemini-2.5-flash",
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS) || 120000,
  corsOrigins: process.env.CORS_ORIGINS
    ? parseList(process.env.CORS_ORIGINS)
    : DEFAULT_CORS_ORIGINS,
};

const missing = ["MONGO_URI", "AI_GATEWAY_API_KEY"].filter(
  (name) => !process.env[name]
);
if (missing.length && config.env !== "test") {
  console.warn(`Missing environment variables: ${missing.join(", ")}`);
}

module.exports = config;
