import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { createDoc, getDoc, listDocs, updateDoc } from "../utils/firestore.js";
import { upload, uploadVideoBuffer } from "../services/cloudinary.service.js";
import { videoProgressSchema } from "../utils/validators.js";

const router = Router();

router.use(requireAuth);

const syncEnrollmentProgress = async (studentId, videoId) => {
  const video = await getDoc("videos", videoId);
  if (!video?.courseId) {
    return;
  }

  const courseVideos = (await listDocs("videos", [["courseId", "==", video.courseId]])).filter(
    (item) => !item.isDeleted,
  );

  const enrollments = await listDocs("enrollments", [
    ["courseId", "==", video.courseId],
    ["studentId", "==", studentId],
  ]);

  if (!enrollments[0]) {
    return;
  }

  const totalVideos = courseVideos.length;
  if (totalVideos === 0) {
    await updateDoc("enrollments", enrollments[0].id, { progressPercent: 0 });
    return;
  }

  const videoIdSet = new Set(courseVideos.map((item) => item.id));
  const allProgress = await listDocs("video_progress", [["studentId", "==", studentId]]);
  const completedVideos = allProgress.filter(
    (item) => videoIdSet.has(item.videoId) && Boolean(item.antiSkipPassed),
  ).length;

  const progressPercent = Math.min(100, Math.round((completedVideos / totalVideos) * 100));

  await updateDoc("enrollments", enrollments[0].id, {
    progressPercent,
    ...(progressPercent >= 100
      ? { completedAt: new Date().toISOString() }
      : { completedAt: null }),
  });
};

router.post(
  "/upload",
  requireRoles("instructor", "admin"),
  upload.single("video"),
  asyncHandler(async (req, res) => {
    const providedVideoUrl = typeof req.body.videoUrl === "string" ? req.body.videoUrl.trim() : "";
    if (!req.file && !providedVideoUrl) {
      return res.status(400).json({ message: "Provide either a video file or a videoUrl" });
    }
    if (!req.body.courseId) return res.status(400).json({ message: "courseId is required" });

    const course = await getDoc("courses", req.body.courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }
    if (req.user.role === "instructor" && course.instructorId !== req.user.uid) {
      return res.status(403).json({ message: "Can only upload videos to your assigned courses" });
    }

    let secureUrl = "";
    let cloudinaryPublicId = null;
    let resolvedTitle = req.body.title;

    if (providedVideoUrl) {
      try {
        const parsed = new URL(providedVideoUrl);
        if (!["http:", "https:"].includes(parsed.protocol)) {
          return res.status(400).json({ message: "videoUrl must be an http/https URL" });
        }
      } catch {
        return res.status(400).json({ message: "Invalid videoUrl" });
      }
      secureUrl = providedVideoUrl;
      resolvedTitle = resolvedTitle || "External Video";
    } else {
      const uploadResult = await uploadVideoBuffer(
        req.file.buffer,
        `${Date.now()}-${req.file.originalname}`,
      );
      secureUrl = uploadResult.secure_url;
      cloudinaryPublicId = uploadResult.public_id;
      resolvedTitle = resolvedTitle || req.file.originalname;
    }

    const videoPayload = {
      uploaderId: req.user.uid,
      courseId: req.body.courseId,
      title: resolvedTitle,
      durationSec: Number(req.body.durationSec ?? 0),
      cloudinaryPublicId,
      secureUrl,
      antiSkipEnabled: true,
      ...(req.body.lessonId ? { lessonId: req.body.lessonId } : {}),
    };

    const video = await createDoc("videos", videoPayload);

    res.status(201).json(video);
  }),
);

router.get(
  "/course/:courseId",
  asyncHandler(async (req, res) => {
    const videos = await listDocs("videos", [["courseId", "==", req.params.courseId]]);
    res.json(videos.filter((video) => !video.isDeleted));
  }),
);

router.patch(
  "/:videoId",
  requireRoles("instructor", "admin"),
  asyncHandler(async (req, res) => {
    const existing = await getDoc("videos", req.params.videoId);
    if (!existing) {
      return res.status(404).json({ message: "Video not found" });
    }

    const course = await getDoc("courses", existing.courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (req.user.role === "instructor" && course.instructorId !== req.user.uid) {
      return res.status(403).json({ message: "Can only update videos in your assigned courses" });
    }

    const updates = {
      ...(req.body.title ? { title: String(req.body.title) } : {}),
      ...(req.body.durationSec !== undefined ? { durationSec: Number(req.body.durationSec) } : {}),
      ...(req.body.secureUrl ? { secureUrl: String(req.body.secureUrl) } : {}),
      ...(req.body.lessonId !== undefined
        ? (req.body.lessonId ? { lessonId: String(req.body.lessonId) } : {})
        : {}),
    };

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid fields provided" });
    }

    const updated = await updateDoc("videos", req.params.videoId, updates);
    res.json(updated);
  }),
);

router.delete(
  "/:videoId",
  requireRoles("instructor", "admin"),
  asyncHandler(async (req, res) => {
    const existing = await getDoc("videos", req.params.videoId);
    if (!existing) {
      return res.status(404).json({ message: "Video not found" });
    }

    const course = await getDoc("courses", existing.courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    if (req.user.role === "instructor" && course.instructorId !== req.user.uid) {
      return res.status(403).json({ message: "Can only delete videos in your assigned courses" });
    }

    await updateDoc("videos", req.params.videoId, { isDeleted: true, deletedAt: new Date().toISOString() });
    res.status(204).send();
  }),
);

router.post(
  "/progress",
  requireRoles("student"),
  asyncHandler(async (req, res) => {
    const payload = videoProgressSchema.parse(req.body);

    const progressDocId = `${req.user.uid}_${payload.videoId}`;

    const progress = await createDoc(
      "video_progress",
      {
        ...payload,
        studentId: req.user.uid,
        resumeAt: payload.watchedSeconds,
        antiSkipPassed: payload.antiSkipPassed && payload.watchedSeconds <= payload.totalSeconds,
        completed:
          Boolean(payload.completed) ||
          (payload.antiSkipPassed && payload.watchedSeconds <= payload.totalSeconds),
      },
      progressDocId,
    );

    await syncEnrollmentProgress(req.user.uid, payload.videoId);

    res.status(201).json(progress);
  }),
);

router.get(
  "/progress/:videoId",
  requireRoles("student"),
  asyncHandler(async (req, res) => {
    const progress = await listDocs("video_progress", [
      ["studentId", "==", req.user.uid],
      ["videoId", "==", req.params.videoId],
    ]);
    res.json(progress[0] ?? null);
  }),
);

router.post(
  "/:videoId/anti-skip-check",
  requireRoles("student"),
  asyncHandler(async (req, res) => {
    const { watchedSeconds, totalSeconds } = req.body;
    const ratio = Number(watchedSeconds) / Number(totalSeconds || 1);
    const passed = ratio >= 0.9;

    const progress = await listDocs("video_progress", [
      ["studentId", "==", req.user.uid],
      ["videoId", "==", req.params.videoId],
    ]);

    if (progress[0]) {
      await updateDoc("video_progress", progress[0].id, { antiSkipPassed: passed });
    }

    await syncEnrollmentProgress(req.user.uid, req.params.videoId);

    res.json({ antiSkipPassed: passed });
  }),
);

export default router;
