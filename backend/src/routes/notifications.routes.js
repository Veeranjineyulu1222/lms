import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { getDoc, listDocs } from "../utils/firestore.js";
import {
  getEmailDebugStatus,
  isSandboxSenderConfigured,
  sendCustomEmail,
} from "../services/email.service.js";

const router = Router();

router.use(requireAuth);

router.get(
  "/status",
  requireRoles("admin"),
  asyncHandler(async (_req, res) => {
    res.json(getEmailDebugStatus());
  }),
);

router.post(
  "/test",
  requireRoles("admin"),
  asyncHandler(async (req, res) => {
    const { to, subject, message } = req.body;
    if (!to || !subject || !message) {
      return res.status(400).json({ message: "to, subject, and message are required" });
    }

    const result = await sendCustomEmail({ recipient: to, subject, message });
    if (!result?.ok) {
      return res.status(500).json({
        message: "Email send failed",
        details: result,
        guidance:
          result?.statusCode === 403
            ? "Resend rejected sender/permissions. Verify domain and use EMAIL_FROM with verified domain."
            : undefined,
      });
    }

    res.json({ message: "Test email sent", result });
  }),
);

router.post(
  "/send",
  requireRoles("admin"),
  asyncHandler(async (req, res) => {
    const { recipients, subject, message, recipientUserIds, recipientRole } = req.body;

    if (!recipients || !subject || !message) {
      return res.status(400).json({ message: "recipients, subject, and message are required" });
    }

    let users = [];
    if (recipients === "all") {
      users = await listDocs("users");
    } else if (recipients === "students") {
      users = await listDocs("users", [["role", "==", "student"]]);
    } else if (recipients === "instructors") {
      users = await listDocs("users", [["role", "==", "instructor"]]);
    } else if (recipients === "selected") {
      if (!Array.isArray(recipientUserIds) || recipientUserIds.length === 0) {
        return res.status(400).json({ message: "recipientUserIds is required for selected recipients" });
      }

      const uniqueIds = [...new Set(recipientUserIds.filter(Boolean))];
      const requestedUsers = await Promise.all(uniqueIds.map((id) => getDoc("users", id)));
      users = requestedUsers.filter(Boolean);

      if (recipientRole === "students") {
        users = users.filter((user) => user.role === "student");
      } else if (recipientRole === "instructors") {
        users = users.filter((user) => user.role === "instructor");
      }
    } else {
      return res.status(400).json({ message: "Invalid recipients option" });
    }

    const targets = users.filter((user) => !!user.email);

    const sandboxConfigured = isSandboxSenderConfigured();
    const singleSelectedRecipient = recipients === "selected" && targets.length === 1;

    if (sandboxConfigured && !singleSelectedRecipient) {
      return res.json({
        message: "Bulk send skipped: sandbox sender is configured",
        requested: targets.length,
        sent: 0,
        failed: 0,
        skipped: true,
        guidance:
          "You are using onboarding@resend.dev. In sandbox mode you can send to one selected user at a time, or use Send Test. For bulk sends, verify a domain in Resend and set EMAIL_FROM to that verified domain.",
      });
    }

    let sent = 0;
    const errors = [];

    for (const user of targets) {
      try {
        const result = await sendCustomEmail({
          recipient: user.email,
          subject,
          message,
        });
        if (result?.ok) sent += 1;
        else if (errors.length < 5) {
          errors.push({ userId: user.id, email: user.email, details: result });
        }
      } catch (error) {
        console.error("Notification email failed", { userId: user.id, error });
        if (errors.length < 5) {
          errors.push({ userId: user.id, email: user.email, details: error?.message || "Unknown" });
        }
      }
    }

    res.json({
      message: "Notification processing completed",
      requested: targets.length,
      sent,
      failed: Math.max(targets.length - sent, 0),
      errors,
    });
  }),
);

export default router;
