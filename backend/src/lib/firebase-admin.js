import admin from "firebase-admin";
import { env } from "../config/env.js";

const canUseServiceAccount =
  !!env.firebaseProjectId && !!env.firebaseClientEmail && !!env.firebasePrivateKey;

const extractProjectIdFromClientEmail = (clientEmail = "") => {
  const domain = clientEmail.split("@")[1] ?? "";
  return domain.split(".")[0] ?? "";
};

const validateFirebaseConfig = () => {
  const serviceAccountProjectId = extractProjectIdFromClientEmail(env.firebaseClientEmail);

  if (
    env.firebaseProjectId &&
    serviceAccountProjectId &&
    env.firebaseProjectId !== serviceAccountProjectId
  ) {
    throw new Error(
      `Firebase config mismatch: FIREBASE_PROJECT_ID=${env.firebaseProjectId} but service account email belongs to project ${serviceAccountProjectId}`,
    );
  }
};

if (!admin.apps.length) {
  validateFirebaseConfig();

  if (!canUseServiceAccount) {
    throw new Error(
      "Firebase Admin credentials are incomplete. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY in Render.",
    );
  }

  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: env.firebaseProjectId,
      clientEmail: env.firebaseClientEmail,
      privateKey: env.firebasePrivateKey,
    }),
  });
}

export const auth = admin.auth();
export const db = admin.firestore();
export const adminSdk = admin;
