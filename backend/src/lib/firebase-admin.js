import admin from "firebase-admin";
import { env } from "../config/env.js";

const canUseServiceAccount =
  !!env.firebaseProjectId && !!env.firebaseClientEmail && !!env.firebasePrivateKey;

if (!admin.apps.length) {
  if (canUseServiceAccount) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: env.firebaseProjectId,
        clientEmail: env.firebaseClientEmail,
        privateKey: env.firebasePrivateKey,
      }),
    });
  } else {
    try {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId: env.firebaseProjectId || undefined,
      });
    } catch {
      admin.initializeApp({
        projectId: env.firebaseProjectId || undefined,
      });
    }
  }
}

export const auth = admin.auth();
export const db = admin.firestore();
export const adminSdk = admin;
