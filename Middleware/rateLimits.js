const { rateLimit } = require("express-rate-limit");

const limitResponse = (message) => ({
  error: { code: "RATE_LIMITED", message },
});

// General limit for every API route.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: limitResponse("Too many requests, please try again later."),
});

// Stricter limit for routes that call the AI model (each call costs credit).
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: limitResponse("Too many AI requests, please try again later."),
});

module.exports = { apiLimiter, aiLimiter };
