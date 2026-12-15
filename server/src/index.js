const path = require("path");
const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const { server, io } = require("./server");
const { connectToDatabase } = require("./config/db");
const { migrateLegacyListingImages, seedDatabaseIfEmpty } = require("./seed");

const port = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    await connectToDatabase();
    await seedDatabaseIfEmpty();
    await migrateLegacyListingImages();
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "0.0.0.0", () => {
        server.off("error", reject);
        console.log(`Smart Food Saver listening on port ${port}`);
        resolve();
      });
    });
  } catch (error) {
    console.error("Could not start the Smart Food Saver API:", error);
    io.close();
    try {
      await mongoose.disconnect();
    } catch (disconnectError) {
      console.error("Could not disconnect from MongoDB after startup failure:", disconnectError);
    }
    process.exitCode = 1;
  }
}

startServer();

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    server.close(async () => {
      try {
        await mongoose.disconnect();
      } catch (error) {
        console.error("Could not disconnect from MongoDB during shutdown:", error);
        process.exitCode = 1;
      }
    });
  });
}
