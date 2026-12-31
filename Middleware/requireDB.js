const { connectDB } = require("../Util/connectDB");
const HttpError = require("../Util/httpError");

// Makes sure MongoDB is connected before a route that needs it runs.
const requireDB = async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    next(new HttpError(503, "DB_UNAVAILABLE", "Database unavailable"));
  }
};

module.exports = requireDB;
