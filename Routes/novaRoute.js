const express = require("express");
const router = express.Router();

const novaController = require("../Controllers/novaController");
const validate = require("../Middleware/validate");
const { aiLimiter } = require("../Middleware/rateLimits");
const { novaRequestSchema } = require("../Validation/schemas");

router.post("/", aiLimiter, validate(novaRequestSchema), novaController);

module.exports = router;
