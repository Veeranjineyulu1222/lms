import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { createDoc, getDoc, listDocs } from "../utils/firestore.js";
import { liveClassSchema } from "../utils/validators.js";
import { sendLiveClassEmail } from "../services/email.service.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/",
  requireRoles("instructor", "admin"),
  asyncHandler(async (req, res) => {
    const payload = liveClassSchema.parse(req.body);
    const session = await createDoc("live_classes", {
      ...payload,
      createdBy: req.user.uid,
      status: "scheduled",
    });

    const enrollments = await listDocs("enrollments", [["courseId", "==", payload.courseId]]);
    for (const enrollment of enrollments) {
      const student = await getDoc("users", enrollment.studentId);
      if (student?.email) {
        await sendLiveClassEmail({
          recipient: student.email,
          classTitle: payload.title,
          schedule: payload.scheduledAt,
          meetingLink: payload.meetingLink,
        });
      }
    }

    res.status(201).json(session);
  }),
);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const classes = await listDocs("live_classes");
    res.json(classes);
  }),
);

export default router;
