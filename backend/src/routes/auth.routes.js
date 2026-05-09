import { Router } from "express";
import crypto from "crypto";
import { asyncHandler } from "../utils/async-handler.js";
import { createAppToken, requireAuth } from "../middleware/auth.js";
import {
  firebaseLoginSchema,
  faceEnrollSchema,
  faceVerifySchema,
  syncUserSchema,
} from "../utils/validators.js";
import { getDoc } from "../utils/firestore.js";
import { sendLoginNotification } from "../services/email.service.js";
import { auth, db } from "../lib/firebase-admin.js";
import { env } from "../config/env.js";

const router = Router();
const ENCRYPTION_ALGO = "aes-256-gcm";

const getDescriptorKey = () => {
  if (!env.faceDescriptorSecret) {
    throw new Error("FACE_DESCRIPTOR_SECRET is not configured");
  }

  return crypto.createHash("sha256").update(env.faceDescriptorSecret).digest();
};

const encryptDescriptor = (descriptor) => {
  const key = getDescriptorKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ENCRYPTION_ALGO, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(descriptor), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return {
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    value: encrypted.toString("base64"),
  };
};

const decryptDescriptor = (payload) => {
  const key = getDescriptorKey();
  const decipher = crypto.createDecipheriv(
    ENCRYPTION_ALGO,
    key,
    Buffer.from(payload.iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(payload.tag, "base64"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.value, "base64")),
    decipher.final(),
  ]);

  return JSON.parse(decrypted.toString("utf8"));
};

const euclideanDistance = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return Number.POSITIVE_INFINITY;
  }

  const squaredSum = a.reduce((acc, value, index) => {
    const diff = Number(value) - Number(b[index]);
    return acc + diff * diff;
  }, 0);

  return Math.sqrt(squaredSum);
};

const decodeTokenPayload = (idToken = "") => {
  try {
    const payloadSegment = idToken.split(".")[1];
    if (!payloadSegment) return null;
    const decodedJson = Buffer.from(payloadSegment, "base64url").toString("utf8");
    return JSON.parse(decodedJson);
  } catch {
    return null;
  }
};

router.post(
  "/firebase-login",
  asyncHandler(async (req, res) => {
    const payload = firebaseLoginSchema.parse(req.body);
    let decoded;

    try {
      decoded = await auth.verifyIdToken(payload.idToken);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid Firebase ID token";
      const tokenPayload = decodeTokenPayload(payload.idToken);

      if (message.includes("incorrect \"aud\" (audience) claim")) {
        return res.status(401).json({
          message:
            "Firebase project mismatch between frontend token and backend service account configuration",
          details: {
            expectedProjectId: env.firebaseProjectId,
            tokenAudience: tokenPayload?.aud ?? null,
            tokenIssuer: tokenPayload?.iss ?? null,
          },
        });
      }

      return res.status(401).json({ message: "Invalid or expired Firebase ID token", details: message });
    }

    const existing = await getDoc("users", decoded.uid);

    const requestedRole = payload.role ?? "student";
    if (!existing && requestedRole === "admin") {
      return res.status(403).json({ message: "Admin signup is disabled" });
    }

    const resolvedRole = existing?.role ?? requestedRole;
    const resolvedStatus =
      existing?.status ?? (resolvedRole === "instructor" ? "pending" : "active");

    const userData = {
      uid: decoded.uid,
      email: decoded.email ?? "",
      role: resolvedRole,
      displayName:
        payload.displayName ?? existing?.displayName ?? decoded.name ?? decoded.email ?? "User",
      photoURL: payload.photoURL ?? existing?.photoURL ?? decoded.picture ?? "",
      status: resolvedStatus,
      lastLoginAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await db.collection("users").doc(decoded.uid).set(
      {
        ...userData,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      },
      { merge: true },
    );

    const user = {
      id: decoded.uid,
      ...userData,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    const token = createAppToken({
      uid: decoded.uid,
      email: decoded.email ?? "",
      role: user.role,
      status: user.status,
    });

    try {
      void sendLoginNotification({
        recipient: user.email,
        device: req.get("user-agent") || undefined,
        ip: req.ip || req.headers["x-forwarded-for"] || undefined,
        time: user.lastLoginAt,
        securityLink: env.clientUrl ? `${env.clientUrl}/account/security` : undefined,
      });
    } catch (err) {
      console.error("Failed to send login notification", err);
    }

    return res.json({ token, user });
  }),
);

router.post(
  "/sync-user",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = syncUserSchema.parse(req.body);
    const existing = await getDoc("users", req.user.uid);

    if (!existing && payload.role === "admin") {
      return res.status(403).json({ message: "Admin signup is disabled" });
    }

    const resolvedRole = existing?.role ?? payload.role;
    const resolvedStatus =
      existing?.status ?? (resolvedRole === "instructor" ? "pending" : "active");

    const userData = {
      uid: req.user.uid,
      email: req.user.email,
      role: resolvedRole,
      displayName: payload.displayName,
      photoURL: payload.photoURL,
      status: resolvedStatus,
      lastLoginAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await db.collection("users").doc(req.user.uid).set(
      {
        ...userData,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      },
      { merge: true },
    );

    const user = {
      id: req.user.uid,
      ...userData,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    res.json(user);
  }),
);

router.post(
  "/face-enroll",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = faceEnrollSchema.parse(req.body);
    const encrypted = encryptDescriptor(payload.descriptor);

    await db.collection("users").doc(req.user.uid).set(
      {
        uid: req.user.uid,
        email: req.user.email,
        faceAuth: {
          enabled: true,
          descriptor: encrypted,
          enrolledAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
      { merge: true },
    );

    res.status(201).json({ message: "Face descriptor enrolled", enabled: true });
  }),
);

router.post(
  "/face-verify",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = faceVerifySchema.parse(req.body);
    const user = await getDoc("users", req.user.uid);
    const storedPayload = user?.faceAuth?.descriptor;

    if (!storedPayload) {
      return res.status(404).json({
        message: "Face authentication is not enrolled for this account",
      });
    }

    const storedDescriptor = decryptDescriptor(storedPayload);
    const threshold = payload.threshold ?? env.faceDistanceThreshold;
    const distance = euclideanDistance(payload.descriptor, storedDescriptor);
    const matched = distance < threshold;

    return res.json({
      matched,
      distance,
      threshold,
    });
  }),
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const me = await getDoc("users", req.user.uid);
    if (!me) return res.status(404).json({ message: "User not found" });
    res.json(me);
  }),
);

export default router;
