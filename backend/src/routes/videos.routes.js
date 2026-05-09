import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { createDoc, getDoc, listDocs, updateDoc } from "../utils/firestore.js";
import { sendProgressUpdateEmail, sendCourseCompletedEmail } from "../services/email.service.js";
import { upload, uploadVideoBuffer } from "../services/cloudinary.service.js";
import { generateAndStoreTranscript } from "../services/transcription.js";
import { isDirectCloudinaryMp4Url } from "../services/video-url.service.js";
import { videoProgressSchema } from "../utils/validators.js";

const router = Router();

router.use(requireAuth);

const isUnsupportedStreamingPageUrl = (videoUrl) => {
  try {
    const parsed = new URL(videoUrl);
    const host = parsed.hostname.toLowerCase();
    return (
      host.includes("youtube.com") ||
      host.includes("youtu.be") ||
      host.includes("vimeo.com") ||
      host.includes("dailymotion.com")
    );
  } catch {
    return false;
  }
};

const validateExternalVideoUrl = async (videoUrl) => {
  let parsedUrl;
  try {
    parsedUrl = new URL(videoUrl);
  } catch {
    return { ok: false, message: "Invalid videoUrl" };
  }

  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    return { ok: false, message: "videoUrl must be an http/https URL" };
  }

  if (isUnsupportedStreamingPageUrl(videoUrl)) {
    return {
      ok: false,
      message:
        "videoUrl must be a direct downloadable media file (mp4/webm/mov). YouTube/Vimeo page URLs are not supported.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(videoUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent": "lms-validator/1.0",
        accept: "video/*,application/octet-stream;q=0.9,*/*;q=0.1",
        range: "bytes=0-1023",
      },
    });

    if (!response.ok) {
      return { ok: false, message: `videoUrl could not be fetched. HTTP ${response.status}` };
    }

    const contentType = String(response.headers.get("content-type") || "").toLowerCase();
    const isVideoLikeContentType =
      !contentType ||
      contentType.startsWith("video/") ||
      contentType.startsWith("application/octet-stream") ||
      contentType.startsWith("binary/octet-stream");

    if (!isVideoLikeContentType) {
      return {
        ok: false,
        message: `videoUrl is not a direct video stream (content-type: ${contentType || "unknown"})`,
      };
    }

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      message: `Unable to validate videoUrl: ${error?.name === "AbortError" ? "request timeout" : (error?.message || "unknown error")}`,
    };
  } finally {
    clearTimeout(timer);
  }
};

const syncEnrollmentProgress = async (studentId, videoId, courseIdHint = null) => {
  const resolvedCourseId = courseIdHint || (await getDoc("videos", videoId))?.courseId;
  if (!resolvedCourseId) {
    return;
  }

  const courseVideos = (await listDocs("videos", [["courseId", "==", resolvedCourseId]])).filter(
    (item) => !item.isDeleted,
  );

  const enrollments = await listDocs("enrollments", [
    ["courseId", "==", resolvedCourseId],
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
  const scopedProgress = await listDocs("video_progress", [
    ["studentId", "==", studentId],
    ["courseId", "==", resolvedCourseId],
  ]);

  // Fallback for older records written before courseId was persisted in video_progress.
  const progressPool = scopedProgress.length
    ? scopedProgress
    : await listDocs("video_progress", [["studentId", "==", studentId]]);

  const completedVideos = progressPool.filter(
    (item) => videoIdSet.has(item.videoId) && Boolean(item.antiSkipPassed),
  ).length;

  const progressPercent = Math.min(100, Math.round((completedVideos / totalVideos) * 100));
  const oldProgress = enrollments[0].progressPercent ?? 0;

  const updated = await updateDoc("enrollments", enrollments[0].id, {
    progressPercent,
    ...(progressPercent >= 100
      ? { completedAt: new Date().toISOString() }
      : { completedAt: null }),
  });

  try {
    // Send progress update if percent increased
    if (progressPercent > (oldProgress || 0)) {
      const student = await getDoc("users", enrollments[0].studentId);
      const course = await getDoc("courses", resolvedCourseId);
      if (student && course) {
        void sendProgressUpdateEmail({
          recipient: student.email,
          courseTitle: course.title,
          progressPercent,
          courseId: course.id,
        });
      }
    }

    // If completed now, send completion email
    if (progressPercent >= 100 && (oldProgress || 0) < 100) {
      const student = await getDoc("users", enrollments[0].studentId);
      const course = await getDoc("courses", resolvedCourseId);
      if (student && course) {
        void sendCourseCompletedEmail({
          recipient: student.email,
          courseTitle: course.title,
          completedAt: updated.completedAt,
        });
      }
    }
  } catch (err) {
    console.error("Failed sending progress/completion email", err);
  }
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
    let cloudinaryPublicId = "";
    let resolvedTitle = req.body.title;

    if (providedVideoUrl) {
      const validation = await validateExternalVideoUrl(providedVideoUrl);
      if (!validation.ok) {
        return res.status(400).json({ message: validation.message });
      }
      if (!isDirectCloudinaryMp4Url(providedVideoUrl)) {
        return res.status(422).json({ error: "Invalid video data" });
      }
      secureUrl = providedVideoUrl;
      cloudinaryPublicId = `external-${Date.now()}`;
      resolvedTitle = resolvedTitle || "External Video";
    } else {
      const uploadResult = await uploadVideoBuffer(
        req.file.buffer,
        `${Date.now()}-${req.file.originalname}`,
      );
      secureUrl = String(uploadResult.secure_url || "").trim();
      cloudinaryPublicId = String(uploadResult.public_id || "").trim();

      if (!cloudinaryPublicId || cloudinaryPublicId.toLowerCase() === "null") {
        return res.status(500).json({ error: "Transcription failed" });
      }

      if (!secureUrl || !isDirectCloudinaryMp4Url(secureUrl)) {
        return res.status(500).json({ error: "Transcription failed" });
      }

      resolvedTitle = resolvedTitle || req.file.originalname;
    }

    const videoPayload = {
      uploaderId: req.user.uid,
      courseId: req.body.courseId,
      title: resolvedTitle,
      durationSec: Number(req.body.durationSec ?? 0),
      cloudinaryPublicId,
      secureUrl,
      invalidVideoData: false,
      invalidVideoReason: null,
      antiSkipEnabled: true,
      ...(req.body.lessonId ? { lessonId: req.body.lessonId } : {}),
    };

    const video = await createDoc("videos", videoPayload);

    void generateAndStoreTranscript(video.id).catch((error) => {
      console.error(`Transcript generation failed for video ${video.id}:`, error?.message || error);
    });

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

    if (updates.secureUrl) {
      if (!isDirectCloudinaryMp4Url(updates.secureUrl)) {
        return res.status(422).json({ error: "Invalid video data" });
      }
      const validation = await validateExternalVideoUrl(updates.secureUrl);
      if (!validation.ok) {
        return res.status(400).json({ message: validation.message });
      }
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
    const video = await getDoc("videos", payload.videoId);

    if (!video || video.isDeleted || !video.courseId) {
      return res.status(404).json({ message: "Video not found" });
    }

    const progressDocId = `${req.user.uid}_${payload.videoId}`;

    const progress = await createDoc(
      "video_progress",
      {
        ...payload,
        studentId: req.user.uid,
        courseId: video.courseId,
        resumeAt: payload.watchedSeconds,
        antiSkipPassed: payload.antiSkipPassed && payload.watchedSeconds <= payload.totalSeconds,
        completed:
          Boolean(payload.completed) ||
          (payload.antiSkipPassed && payload.watchedSeconds <= payload.totalSeconds),
      },
      progressDocId,
    );

    await syncEnrollmentProgress(req.user.uid, payload.videoId, video.courseId);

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

    await syncEnrollmentProgress(
      req.user.uid,
      req.params.videoId,
      progress[0]?.courseId ? String(progress[0].courseId) : null,
    );

    res.json({ antiSkipPassed: passed });
  }),
);

export default router;
