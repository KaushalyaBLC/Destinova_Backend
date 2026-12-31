const Industry = require("../Models/industryModel");
const Cluster = require("../Models/clusterModel");
const buildCareerPrompt = require("../Services/careerPrompt");
const { generateJson } = require("../Services/aiClient");
const HttpError = require("../Util/httpError");

// Express 5 forwards errors thrown in async handlers to the error handler.

const getIndustry = async (req, res) => {
  const { industry_name } = req.validated.params;
  const industry = await Industry.findOne({ industry: industry_name.toLowerCase() }).lean();
  if (!industry) throw new HttpError(404, "INDUSTRY_NOT_FOUND", "Industry not found");
  res.status(200).json(industry);
};

const getCluster = async (req, res) => {
  const { cluster_name } = req.validated.params;
  const cluster = await Cluster.findOne({ name: cluster_name }).lean();
  if (!cluster) throw new HttpError(404, "CLUSTER_NOT_FOUND", "Cluster not found");
  res.status(200).json(cluster);
};

const getCareerData = async (req, res) => {
  const { career } = req.validated.params;
  const result = await generateJson(buildCareerPrompt(career));
  res.status(200).json(result);
};

module.exports = { getIndustry, getCluster, getCareerData };
