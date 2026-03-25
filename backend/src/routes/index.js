import { Router } from "express";
import authRoutes from "./auth.routes.js";
import usersRoutes from "./users.routes.js";
import coursesRoutes from "./courses.routes.js";
import videosRoutes from "./videos.routes.js";
import quizzesRoutes from "./quizzes.routes.js";
import forumRoutes from "./forum.routes.js";
import liveClassesRoutes from "./live-classes.routes.js";
import rewardsRoutes from "./rewards.routes.js";
import paymentsRoutes from "./payments.routes.js";
import activityRoutes from "./activity.routes.js";
import notificationsRoutes from "./notifications.routes.js";
import assistantRoutes from "./assistant.routes.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "lms-backend" });
});

router.use("/auth", authRoutes);
router.use("/users", usersRoutes);
router.use("/courses", coursesRoutes);
router.use("/videos", videosRoutes);
router.use("/quizzes", quizzesRoutes);
router.use("/forum", forumRoutes);
router.use("/live-classes", liveClassesRoutes);
router.use("/rewards", rewardsRoutes);
router.use("/payments", paymentsRoutes);
router.use("/activity", activityRoutes);
router.use("/notifications", notificationsRoutes);
router.use("/", assistantRoutes);

export default router;
