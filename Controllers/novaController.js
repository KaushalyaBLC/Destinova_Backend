const buildNovaPrompt = require("../Services/novaPrompt");
const { generateJson } = require("../Services/aiClient");
const { saveSubmission } = require("../Services/customerService");
const { connectDB } = require("../Util/connectDB");

const novaController = async (req, res) => {
  const { personalData, educationDetails, answers } = req.validated.body;

  // Education details for the user's level (grades, subjects or degree)
  const educationResult = educationDetails[personalData.education] ?? {};

  const result = await generateJson(buildNovaPrompt(personalData, educationResult, answers));

  // Save before responding: on serverless hosts (Vercel) work started after
  // the response is sent may never finish. A failed save is logged but does
  // not take the user's result away.
  try {
    await connectDB();
    await saveSubmission(personalData, answers, req.ip);
  } catch (error) {
    console.error("Failed to save submission:", error.message);
  }

  res.status(200).json(result);
};

module.exports = novaController;
