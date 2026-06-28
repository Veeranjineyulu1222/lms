import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import apiRouter from "./routes/index.js";
import { env, validateRuntimeConfig } from "./config/env.js";

validateRuntimeConfig();

const app = express();
const localhostOriginPattern = /^http:\/\/localhost:\d+$/;
const productionOriginPattern = /^https?:\/\/([a-z0-9-]+\.)*easysmartlearningwithveeru\.tech$/i;
const normalizeOrigin = (value = "") => String(value).trim().replace(/\/+$/, "");
const allowedOrigins = new Set(env.clientUrls.map(normalizeOrigin));

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = normalizeOrigin(origin);

    if (
      allowedOrigins.has(normalizedOrigin) ||
      localhostOriginPattern.test(normalizedOrigin) ||
      productionOriginPattern.test(normalizedOrigin)
    ) {
      return callback(null, true);
    }

    console.warn(`[CORS] blocked origin: ${normalizedOrigin}`);
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Accept", "Origin", "X-Requested-With"],
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(helmet());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));

app.get("/", (_req, res) => {
  res.json({
    status: "ok",
    service: "lms-backend",
    api: "/api",
    health: "/api/health",
  });
});

app.get("/api", (_req, res) => {
  res.json({
    status: "ok",
    service: "lms-backend",
    health: "/api/health",
  });
});

app.use("/api", apiRouter);

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err?.name === "ZodError") {
    return res.status(400).json({ message: "Validation error", details: err.errors });
  }
  const statusCode = Number(err?.statusCode) || 500;
  return res.status(statusCode).json({
    message: err?.message || "Internal server error",
    ...(err?.code ? { code: err.code } : {}),
  });
});

app.listen(env.port, () => {
  console.log(`LMS backend running on port ${env.port}`);
});
