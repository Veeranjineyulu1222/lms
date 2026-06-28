import dotenv from "dotenv";

dotenv.config();

const normalizePrivateKey = (value = "") => value.replace(/\\n/g, "\n");
const normalizeString = (value = "") => String(value).trim();
const splitCsv = (value = "") =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
const normalizeOrigin = (value = "") => String(value).trim().replace(/\/+$/, "");
const defaultClientUrls = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:5175",
  "http://localhost:5176",
  "http://localhost:5177",
  "https://easysmartlearningwithveeru.tech",
  "https://www.easysmartlearningwithveeru.tech",
].map(normalizeOrigin);
const configuredClientUrls = splitCsv(process.env.CLIENT_URLS ?? process.env.CLIENT_URL ?? "").map(
  normalizeOrigin,
);
const mergedClientUrls = Array.from(new Set([...defaultClientUrls, ...configuredClientUrls]));

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 5000),
  clientUrl: normalizeOrigin(process.env.CLIENT_URL ?? defaultClientUrls[0]),
  clientUrls: mergedClientUrls,
  jwtSecret: normalizeString(process.env.JWT_SECRET ?? ""),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "7d",
  faceDistanceThreshold: Number(process.env.FACE_DISTANCE_THRESHOLD ?? 0.48),
  faceDescriptorSecret: process.env.FACE_DESCRIPTOR_SECRET ?? "",
  firebaseProjectId: normalizeString(process.env.FIREBASE_PROJECT_ID ?? ""),
  firebaseClientEmail: normalizeString(process.env.FIREBASE_CLIENT_EMAIL ?? ""),
  firebasePrivateKey: normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY ?? ""),
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  emailFrom: process.env.EMAIL_FROM ?? "LMS <no-reply@example.com>",
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME ?? "",
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY ?? "",
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET ?? "",
  openaiApiKey: normalizeString(process.env.OPENAI_API_KEY ?? ""),
  groqApiKey: normalizeString(process.env.GROQ_API_KEY ?? ""),
  groqModel: normalizeString(process.env.GROQ_MODEL ?? "llama-3.1-8b-instant"),
};

export const validateRuntimeConfig = () => {
  const missing = [];

  if (!env.jwtSecret) {
    missing.push("JWT_SECRET");
  }

  if (!env.firebaseProjectId) {
    missing.push("FIREBASE_PROJECT_ID");
  }

  if (!env.firebaseClientEmail) {
    missing.push("FIREBASE_CLIENT_EMAIL");
  }

  if (!env.firebasePrivateKey) {
    missing.push("FIREBASE_PRIVATE_KEY");
  }

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
};
