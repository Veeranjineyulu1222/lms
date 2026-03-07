import dotenv from "dotenv";

dotenv.config();

const normalizePrivateKey = (value = "") => value.replace(/\\n/g, "\n");
const splitCsv = (value = "") =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 5000),
  clientUrl: process.env.CLIENT_URL ?? "http://localhost:5173",
  clientUrls: splitCsv(process.env.CLIENT_URLS ?? process.env.CLIENT_URL ?? ""),
  faceDistanceThreshold: Number(process.env.FACE_DISTANCE_THRESHOLD ?? 0.48),
  faceDescriptorSecret: process.env.FACE_DESCRIPTOR_SECRET ?? "",
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID ?? "",
  firebaseClientEmail: process.env.FIREBASE_CLIENT_EMAIL ?? "",
  firebasePrivateKey: normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY ?? ""),
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  emailFrom: process.env.EMAIL_FROM ?? "LMS <no-reply@example.com>",
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME ?? "",
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY ?? "",
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET ?? "",
};
