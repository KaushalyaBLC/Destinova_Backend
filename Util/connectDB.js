const mongoose = require("mongoose");
const config = require("./config");

// Reject query filters that contain MongoDB operators such as $ne or $gt
// coming from user input (NoSQL injection protection).
mongoose.set("sanitizeFilter", true);

// Cache the connection so it is opened once per server instance.
// On Vercel a warm function instance reuses it between requests.
let connectionPromise = null;

const connectDB = () => {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);

  if (!connectionPromise) {
    if (!config.mongoUri) {
      return Promise.reject(new Error("MONGO_URI is not set"));
    }
    connectionPromise = mongoose
      .connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 })
      .then((connection) => {
        console.log("MongoDB connected");
        return connection;
      })
      .catch((error) => {
        connectionPromise = null; // allow a retry on the next request
        throw error;
      });
  }
  return connectionPromise;
};

const disconnectDB = () => mongoose.disconnect();

module.exports = { connectDB, disconnectDB };
