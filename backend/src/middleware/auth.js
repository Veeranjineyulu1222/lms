import jwt from "jsonwebtoken";
import { db } from "../lib/firebase-admin.js";
import { env } from "../config/env.js";

const requireJwtSecret = () => {
  if (!env.jwtSecret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return env.jwtSecret;
};

export const createAppToken = (payload) =>
  jwt.sign(payload, requireJwtSecret(), { expiresIn: env.jwtExpiresIn });

export const requireAuth = async (req, res, next) => {
  try {
    const bearer = req.headers.authorization;
    if (!bearer || !bearer.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Missing auth token" });
    }

    const token = bearer.slice(7);
    const decoded = jwt.verify(token, requireJwtSecret());
    const userDoc = await db.collection("users").doc(decoded.uid).get();

    if (!userDoc.exists) {
      return res.status(403).json({ message: "User profile not found" });
    }

    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      ...userDoc.data(),
    };

    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
};

export const requireRoles = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  if (!roles.includes(req.user.role)) {
    return res.status(403).json({
      message: `Forbidden. Required role: ${roles.join(", ")}`,
    });
  }

  if (
    req.user.role === "instructor" &&
    roles.includes("instructor") &&
    req.user.status !== "active"
  ) {
    return res.status(403).json({
      message:
        "Your request is under review please wait till admin accepts your request",
    });
  }

  next();
};
