import express from "express";
import cors from "cors";
import "dotenv/config";
import { dbConnect } from "./config/dbConnect.js";
import { ensureSchema, seedDatabase } from "./scripts/seedDatabase.js";
import { sendError } from "./utils/apiResponse.js";

import authRoutes from "./routes/auth.route.js";
import userRoutes from "./routes/user.route.js";
import propertyRoutes from "./routes/property.route.js";
import listingRoutes from "./routes/listing.route.js";
import transactionRoutes from "./routes/transaction.route.js";
import agentRoutes from "./routes/agent.route.js";
import officeRoutes from "./routes/office.route.js";
import adminRoutes from "./routes/admin.route.js";
import analyticsRoutes from "./routes/analytics.route.js";
import publicRoutes from "./routes/public.route.js";

await dbConnect();
await ensureSchema();

if (process.env.AUTO_SEED === "true") {
  await seedDatabase();
}

const app = express();

const normalizeOrigin = (url) => url.trim().replace(/\/+$/, "");
const configuredOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(",").map(normalizeOrigin).filter(Boolean)
  : [];
const allowedOrigins = [
  ...new Set([
    ...configuredOrigins,
    "https://urban-enclaves.vercel.app",
    "http://localhost:5173",
  ]),
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(normalizeOrigin(origin))) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

app.use(express.json());

// Routes (matching UrbanBackend paths)
app.use("/auth", authRoutes);
app.use("/public", publicRoutes);
app.use("/admin", adminRoutes);
app.use("/analytics", analyticsRoutes);
app.use("/api/users", userRoutes);
app.use("/api/properties", propertyRoutes);
app.use("/api/listings", listingRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/agents", agentRoutes);
app.use("/api/offices", officeRoutes);

app.get("/", (_req, res) => {
  res.json({ message: "UrbanEnclaves backend is running" });
});

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use((_req, res) => {
  sendError(res, 404, "Wrong API endpoint", "NOT_FOUND");
});

// Global Error Handling Middleware
app.use((err, _req, res, _next) => {
  console.error(err);
  const statusCode = err.statusCode || 500;
  sendError(res, statusCode, err.message || "Internal server error");
});

const PORT = process.env.PORT || 8080;

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server is running at port ${PORT}`);
  });
}

export default app;
