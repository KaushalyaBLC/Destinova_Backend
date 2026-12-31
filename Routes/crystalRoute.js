const express = require("express");
const router = express.Router();

const { getIndustry, getCluster, getCareerData } = require("../Controllers/crystalController");
const validate = require("../Middleware/validate");
const requireDB = require("../Middleware/requireDB");
const { aiLimiter } = require("../Middleware/rateLimits");
const {
  industryParamsSchema,
  clusterParamsSchema,
  careerParamsSchema,
} = require("../Validation/schemas");

router.get("/industry/:industry_name", validate(industryParamsSchema, "params"), requireDB, getIndustry);
router.get("/cluster/:cluster_name", validate(clusterParamsSchema, "params"), requireDB, getCluster);
router.get("/career/:career", aiLimiter, validate(careerParamsSchema, "params"), getCareerData);

module.exports = router;
