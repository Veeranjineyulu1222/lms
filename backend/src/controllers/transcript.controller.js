import { getDoc, updateDoc } from "../utils/firestore.js";
import {
  generateAndStoreTranscript,
} from "../services/transcription.js";
import { validateVideoRecordForTranscript } from "../services/video-url.service.js";

export const generateTranscriptController = async (req, res) => {
  try {
    const recordId = String(req.params.id || "").trim();
    console.log("[Transcript] incoming request ID:", recordId);

    if (!recordId) {
      return res.status(404).json({ error: "Record not found" });
    }

    const video = await getDoc("videos", recordId);
    console.log("[Transcript] database fetch result:", {
      id: recordId,
      found: Boolean(video),
      secureUrl: video?.secureUrl || null,
      isDeleted: Boolean(video?.isDeleted),
    });

    if (!video || video.isDeleted) {
      return res.status(404).json({ error: "Record not found" });
    }

    const course = await getDoc("courses", video.courseId);
    if (!course) {
      return res.status(404).json({ error: "Record not found" });
    }

    if (course.instructorId !== req.user.uid) {
      return res.status(403).json({ error: "Can only generate transcripts for your assigned courses" });
    }

    const validation = validateVideoRecordForTranscript(video);
    if (!validation.ok) {
      await updateDoc("videos", recordId, {
        invalidVideoData: true,
        invalidVideoReason: validation.reason,
      });
      return res.status(422).json({ error: "Invalid video URL" });
    }

    const selectedVideoUrl = String(validation.secureUrl || "").trim();
    console.log("[Transcript] video URL:", selectedVideoUrl);

    const result = await generateAndStoreTranscript(recordId, {
      force: Boolean(req.body?.force),
      videoRecord: { ...video, secureUrl: selectedVideoUrl },
      resolvedVideoUrl: selectedVideoUrl,
    });

    return res.json({
      success: true,
      transcript: result.transcriptText,
    });
  } catch (err) {
    console.error("FULL ERROR:", err);

    if (err?.statusCode === 404) {
      return res.status(404).json({ error: err.message || "Record not found" });
    }

    if (err?.statusCode === 422) {
      return res.status(422).json({ error: err.message || "Invalid video URL" });
    }

    return res.status(500).json({ error: err?.message || "Transcription failed" });
  }
};
