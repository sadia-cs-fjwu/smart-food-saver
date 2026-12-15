const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const { connectToDatabase } = require("./config/db");
const CrawlLog = require("./models/CrawlLog");
const FoodListing = require("./models/FoodListing");
const Order = require("./models/Order");
const SearchIndex = require("./models/SearchIndex");
const User = require("./models/User");

const demoAdminEmail = process.env.DEMO_ADMIN_EMAIL || "admin@smartfoodsaver.local";
const localAdminPassword = "AdminFood!2026";
const localDemoUserPassword = "FoodSaverDemo!2026";
const sellerNames = ["Daily Crumb Bakery", "Green Basket Market"];

const listings = [
  {
    title: "Fresh sourdough loaves",
    description: "Two crusty, slow-fermented loaves baked fresh this morning.",
    category: "Bakery",
    price: 350,
    originalPrice: 600,
    quantity: 2,
    unit: "loaves",
    pickupLocation: "Gulberg III, Lahore",
    sellerName: sellerNames[0],
    allergens: ["gluten"],
    imageUrl:
      "https://images.unsplash.com/photo-1613396874083-2d5fbe59ae79?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=1080",
  },
  {
    title: "Seasonal fruit box",
    description: "A generous mix of ripe guavas, kinnow and bananas. Great for sharing.",
    category: "Produce",
    price: 420,
    originalPrice: 750,
    quantity: 3,
    unit: "boxes",
    pickupLocation: "DHA Phase 5, Karachi",
    sellerName: sellerNames[1],
    allergens: [],
    imageUrl:
      "https://images.unsplash.com/photo-1490474418585-ba9bad8fd0ea?auto=format&fit=crop&w=900&q=85",
  },
  {
    title: "Homestyle biryani meal",
    description: "A hearty chicken biryani serving with raita, prepared today.",
    category: "Meals",
    price: 280,
    originalPrice: 450,
    quantity: 4,
    unit: "servings",
    pickupLocation: "F-7, Islamabad",
    sellerName: sellerNames[1],
    allergens: ["dairy"],
    imageUrl:
      "https://images.unsplash.com/photo-1631515243349-e0cb75fb8d3a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=NHwxMjA3fDA&ixlib=rb-4.1.0&q=80&w=1080",
  },
  {
    title: "Mini brownie box",
    description: "Six rich chocolate brownies from today's bake. A little imperfect, still delicious.",
    category: "Desserts",
    price: 300,
    originalPrice: 520,
    quantity: 2,
    unit: "boxes",
    pickupLocation: "Johar Town, Lahore",
    sellerName: sellerNames[0],
    allergens: ["gluten", "dairy", "eggs"],
    imageUrl:
      "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=900&q=85",
  },
  {
    title: "Farm-fresh yogurt tubs",
    description: "Creamy plain yogurt, chilled and ready for pickup before closing.",
    category: "Dairy",
    price: 180,
    originalPrice: 300,
    quantity: 5,
    unit: "tubs",
    pickupLocation: "Satellite Town, Rawalpindi",
    sellerName: sellerNames[1],
    allergens: ["dairy"],
    imageUrl:
      "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=900&q=85",
  },
  {
    title: "Roasted veggie lunch bowl",
    description: "Colorful roasted vegetables, rice and house dressing in a filling bowl.",
    category: "Meals",
    price: 320,
    originalPrice: 550,
    quantity: 3,
    unit: "bowls",
    pickupLocation: "Clifton, Karachi",
    sellerName: sellerNames[0],
    allergens: [],
    imageUrl:
      "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=85",
  },
].map((listing) => ({
  ...listing,
  preparedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
  pickupDeadlineAt: new Date(Date.now() + 12 * 60 * 60 * 1000),
  expiryAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
}));

async function seedDatabaseIfEmpty() {
  const [userCount, listingCount, orderCount, searchTermCount, crawlLogCount] =
    await Promise.all([
      User.countDocuments(),
      FoodListing.countDocuments(),
      Order.countDocuments(),
      SearchIndex.countDocuments(),
      CrawlLog.countDocuments(),
    ]);

  if (userCount + listingCount + orderCount + searchTermCount + crawlLogCount > 0) {
    console.log("Database contains application data; skipping demo seed.");
    return false;
  }

  const adminPassword =
    process.env.DEMO_ADMIN_PASSWORD ||
    (process.env.NODE_ENV === "production" ? "" : localAdminPassword);
  const demoUserPassword =
    process.env.DEMO_USER_PASSWORD ||
    (process.env.NODE_ENV === "production" ? "" : localDemoUserPassword);
  if (adminPassword.length < 12) {
    throw new Error(
      "Set DEMO_ADMIN_PASSWORD to at least 12 characters before seeding an empty production database."
    );
  }
  if (demoUserPassword.length < 12) {
    throw new Error(
      "Set DEMO_USER_PASSWORD to at least 12 characters before seeding an empty production database."
    );
  }

  const [adminHash, demoUserHash] = await Promise.all([
    bcrypt.hash(adminPassword, 12),
    bcrypt.hash(demoUserPassword, 12),
  ]);
  const users = await User.create([
    {
      name: "Smart Food Saver Admin",
      email: demoAdminEmail,
      passwordHash: adminHash,
      role: "admin",
    },
    {
      name: sellerNames[0],
      email: "daily.crumb.bakery@example.com",
      passwordHash: demoUserHash,
      role: "seller",
    },
    {
      name: sellerNames[1],
      email: "green.basket.market@example.com",
      passwordHash: demoUserHash,
      role: "seller",
    },
    {
      name: "Ali Khan",
      email: "ali.customer@example.com",
      passwordHash: demoUserHash,
      role: "customer",
    },
    {
      name: "Noor Ahmed",
      email: "noor.customer@example.com",
      passwordHash: demoUserHash,
      role: "customer",
    },
  ]);

  const sellersByName = new Map(
    users.filter((user) => user.role === "seller").map((user) => [user.name, user])
  );
  await FoodListing.create(
    listings.map((listing) => ({
      ...listing,
      seller: sellersByName.get(listing.sellerName)._id,
    }))
  );
  console.log("Seeded 6 listings, 2 sellers, 2 customers, and 1 administrator.");
  return true;
}

async function migrateLegacyListingImages() {
  const uploadsDirectory = path.resolve(__dirname, "../uploads");
  if (!fs.existsSync(uploadsDirectory)) return 0;

  const contentTypes = new Map([
    [".jpg", "image/jpeg"],
    [".jpeg", "image/jpeg"],
    [".png", "image/png"],
    [".webp", "image/webp"],
  ]);
  const legacyListings = await FoodListing.find({
    imageUrl: /^\/uploads\//,
    imageData: { $exists: false },
  });
  let migrated = 0;

  for (const listing of legacyListings) {
    const filename = path.basename(listing.imageUrl);
    const filePath = path.join(uploadsDirectory, filename);
    const contentType = contentTypes.get(path.extname(filename).toLowerCase());
    if (!contentType || !fs.existsSync(filePath)) {
      console.warn(`Legacy photo for listing ${listing._id} is missing; it could not be migrated.`);
      continue;
    }

    const imageData = await fs.promises.readFile(filePath);
    if (imageData.length > 5 * 1024 * 1024) {
      console.warn(`Legacy photo for listing ${listing._id} exceeds the 5 MB upload limit.`);
      continue;
    }

    listing.imageData = imageData;
    listing.imageContentType = contentType;
    listing.imageUrl = `/api/listings/${listing._id}/image`;
    await listing.save();
    migrated += 1;
  }

  if (migrated) console.log(`Migrated ${migrated} legacy listing photos into MongoDB.`);
  return migrated;
}

async function seed() {
  try {
    await connectToDatabase();
    await seedDatabaseIfEmpty();
    await migrateLegacyListingImages();
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  seed().catch((error) => {
    console.error("Could not seed sample data:", error);
    process.exitCode = 1;
  });
}

module.exports = { migrateLegacyListingImages, seedDatabaseIfEmpty };
