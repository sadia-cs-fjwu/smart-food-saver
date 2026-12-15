# Smart Food Saver

Smart Food Saver is a full-stack marketplace that helps local sellers offer surplus food at reduced prices. Customers can find deals, reserve food, and pay at pickup; sellers manage listings and pickups; administrators oversee the marketplace.

## Technologies

| Technology | Where it is used |
| --- | --- |
| React and React Router | Responsive pages, forms, navigation, and role-protected views in `website/src` |
| Vite | Frontend development and production build in `website` |
| Node.js and Express | REST API, session handling, crawler pages, and production static hosting in `server` |
| MongoDB and Mongoose | Users, food listings, uploaded image bytes, orders, sessions, search index, and crawl logs |
| `express-session` and `connect-mongo` | Persistent login sessions and secure cookies |
| Socket.IO | Live listing and inventory updates across open browser pages |
| `bcryptjs` | Password hashing |
| Multer | In-memory, size-limited seller photo uploads persisted in MongoDB |
| PDFKit and CSV | Downloadable order receipts and seller exports |
| Chart.js | Admin food-saved and money-saved chart |
| npm and `concurrently` | Workspace dependencies and local frontend/backend development |

## Run locally

1. Install the root and application dependencies:

   ```powershell
   npm install
   npm install --prefix server
   npm install --prefix website
   ```

2. Copy `.env.example` to `.env`, start MongoDB, and set `MONGODB_URI` and a long random `SESSION_SECRET` in `.env`.

3. Start the website and API together:

   ```powershell
   npm run dev
   ```

   Open `http://localhost:5173`. The API listens on `http://localhost:5000`.

For a local production-mode check, run `npm run build` and then `npm start`; Express serves the built website and API from one port. Render uses these same build and start commands.

## Demo accounts

These accounts are created only when the application database is empty. Production requires private `DEMO_ADMIN_PASSWORD` and `DEMO_USER_PASSWORD` values (at least 12 characters each); the latter is shared by the four demo seller/customer accounts. Do not use the local defaults on a public deployment.

| Role | Email | Local demo password |
| --- | --- | --- |
| Administrator | `admin@smartfoodsaver.local` | `AdminFood!2026` |
| Seller | `daily.crumb.bakery@example.com` | `FoodSaverDemo!2026` |
| Seller | `green.basket.market@example.com` | `FoodSaverDemo!2026` |
| Customer | `ali.customer@example.com` | `FoodSaverDemo!2026` |
| Customer | `noor.customer@example.com` | `FoodSaverDemo!2026` |

## Features

- Search, category, budget, countdown, recently viewed, and personalized recommendations.
- Food-safety details, order checkout, pickup codes, cancellation, and quantity restoration.
- Seller listing create/edit, MongoDB-backed photo uploads, donation listings, pickup verification, and daily CSV export.
- Admin user/listing/order management, analytics chart, crawler controls, and crawler history.
- Same-site HTML crawler, MongoDB inverted search index, and ranked search.
- PDF pickup receipts, role-protected accounts, bcrypt password hashes, and MongoDB-backed sessions.
- Socket.IO pushes listing, quantity, donation, and order changes to open Browse, recommendation, and Food Details views.

Photos are stored as MongoDB binary data (maximum upload size 5 MB). Crawler log entries are stored in MongoDB and expire after 90 days. No uploaded photos or crawl logs depend on the service's local filesystem.

## Deploy to Render

The root `render.yaml` configures a single free web service. Connect the repository in Render, provide a MongoDB Atlas connection string as `MONGODB_URI`, and set private `DEMO_ADMIN_PASSWORD` and `DEMO_USER_PASSWORD` values of at least 12 characters. Render generates `SESSION_SECRET`. The Express service serves the frontend build and API together.

## Live link

`https://your-service.onrender.com`
