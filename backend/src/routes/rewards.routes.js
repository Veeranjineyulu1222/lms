import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { createDoc, listDocs } from "../utils/firestore.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/award",
  requireRoles("admin", "instructor"),
  asyncHandler(async (req, res) => {
    const { studentId, reason, points = 0, badge = null, certificate = null } = req.body;
    if (!studentId || !reason) {
      return res.status(400).json({ message: "studentId and reason are required" });
    }

    const reward = await createDoc("rewards", {
      studentId,
      awardedBy: req.user.uid,
      reason,
      points,
      badge,
      certificate,
    });

    res.status(201).json(reward);
  }),
);

router.get(
  "/mine",
  requireRoles("student"),
  asyncHandler(async (req, res) => {
    const rewards = await listDocs("rewards", [["studentId", "==", req.user.uid]]);
    res.json(rewards);
  }),
);

export default router;
