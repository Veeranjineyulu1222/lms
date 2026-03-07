import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { createDoc, listDocs } from "../utils/firestore.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/log",
  asyncHandler(async (req, res) => {
    const { action, entityType, entityId, meta = {} } = req.body;
    if (!action || !entityType) {
      return res.status(400).json({ message: "action and entityType are required" });
    }

    const log = await createDoc("activity_logs", {
      actorId: req.user.uid,
      actorRole: req.user.role,
      action,
      entityType,
      entityId: entityId || null,
      meta,
    });

    res.status(201).json(log);
  }),
);

router.get(
  "/",
  requireRoles("admin"),
  asyncHandler(async (_req, res) => {
    const logs = await listDocs("activity_logs");
    res.json(logs);
  }),
);

export default router;
