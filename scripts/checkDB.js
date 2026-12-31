// Read-only MongoDB check. Usage: npm run check:db
// Connects with MONGO_URI from .env, pings the server and lists each
// collection with its document count. Never writes anything.
const mongoose = require("mongoose");
const config = require("../Util/config");

const main = async () => {
  if (!config.mongoUri) {
    console.error("MONGO_URI is not set in .env");
    process.exit(1);
  }

  const started = Date.now();
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
  const db = mongoose.connection.db;
  await db.admin().ping();
  console.log(`Connected to "${db.databaseName}" in ${Date.now() - started} ms`);

  const collections = await db.listCollections().toArray();
  if (!collections.length) console.log("No collections yet (empty database)");
  for (const { name } of collections) {
    console.log(`  ${name}: ${await db.collection(name).estimatedDocumentCount()} documents`);
  }
};

main()
  .catch((error) => {
    console.error("MongoDB check failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
