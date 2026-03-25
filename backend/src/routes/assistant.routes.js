import { Router } from "express";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { chatRateLimit } from "../middleware/chat-rate-limit.js";
import { asyncHandler } from "../utils/async-handler.js";
import { getDoc, listDocs } from "../utils/firestore.js";
import { askGroqWithTranscript } from "../services/chatbot.js";
import { generateTranscriptController } from "../controllers/transcript.controller.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/generate-transcript/:id",
  requireRoles("instructor"),
  asyncHandler(generateTranscriptController),
);

router.get(
  "/transcript/:videoId",
  asyncHandler(async (req, res) => {
    const transcript = await getDoc("video_transcripts", req.params.videoId);

    if (!transcript) {
      return res.status(404).json({ message: "Transcript not found" });
    }

    return res.json(transcript);
  }),
);

router.get(
  "/search-transcript",
  asyncHandler(async (req, res) => {
    const query = String(req.query.query ?? "").trim().toLowerCase();
    const videoIdFilter = String(req.query.videoId ?? "").trim();
    const requestedLimit = Number(req.query.limit ?? 20);
    const resultLimit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(Math.floor(requestedLimit), 1), 50)
      : 20;

    if (!query) {
      return res.status(400).json({ message: "query is required" });
    }

    const queryTerms = Array.from(
      new Set(
        query
          .replace(/[^a-z0-9\s]/g, " ")
          .split(/\s+/)
          .filter((word) => word.length >= 3),
      ),
    );

    if (!queryTerms.length) {
      return res.status(400).json({ message: "query must include at least one 3+ character term" });
    }

    let transcripts = videoIdFilter
      ? [await getDoc("video_transcripts", videoIdFilter)].filter(Boolean)
      : await listDocs(
          "video_transcripts",
          [["searchTerms", "array-contains", queryTerms[0]]],
          { limit: resultLimit },
        );

    if (!videoIdFilter && transcripts.length === 0) {
      transcripts = await listDocs("video_transcripts", [], { limit: Math.min(resultLimit * 4, 200) });
    }

    const results = transcripts
      .map((transcript) => {
        const segments = Array.isArray(transcript.segments) ? transcript.segments : [];
        const matches = segments
          .filter((segment) => String(segment.text ?? "").toLowerCase().includes(query))
          .map((segment) => ({
            text: String(segment.text ?? "").trim(),
            startTime: Number(segment.startTime ?? 0),
            endTime: Number(segment.endTime ?? 0),
          }));

        if (!matches.length && !String(transcript.fullText ?? "").toLowerCase().includes(query)) {
          return null;
        }

        return {
          videoId: transcript.videoId,
          fullText: transcript.fullText,
          matches,
        };
      })
      .filter(Boolean)
      .slice(0, resultLimit);

    return res.json({ query, limit: resultLimit, results });
  }),
);

router.post(
  "/chat",
  requireRoles("student"),
  chatRateLimit,
  asyncHandler(async (req, res) => {
    const { userQuery, videoId, courseId, mode = "doubt" } = req.body ?? {};

    if (typeof userQuery !== "string" || !userQuery.trim()) {
      return res.status(400).json({ message: "userQuery is required" });
    }

    const normalizedMode = ["explain", "summary", "doubt"].includes(mode) ? mode : "doubt";

    let transcript = null;
    let contextSource = "general";

    if (videoId) {
      transcript = await getDoc("video_transcripts", String(videoId));
      contextSource = transcript ? "video" : "general";
    } else if (courseId) {
      const courseVideos = (await listDocs("videos", [["courseId", "==", String(courseId)]]))
        .filter((video) => !video.isDeleted)
        .slice(0, 8);

      const transcriptDocs = await Promise.all(
        courseVideos.map((video) => getDoc("video_transcripts", video.id)),
      );

      const available = transcriptDocs.filter(Boolean);
      if (available.length) {
        transcript = {
          videoId: null,
          fullText: available.map((item) => String(item.fullText ?? "")).join("\n\n"),
          segments: available.flatMap((item) =>
            Array.isArray(item.segments)
              ? item.segments.map((segment) => ({
                  text: String(segment.text ?? ""),
                  startTime: Number(segment.startTime ?? 0),
                  endTime: Number(segment.endTime ?? 0),
                }))
              : [],
          ),
        };
        contextSource = "course";
      }
    }

    const chatResult = await askGroqWithTranscript({
      userQuery: userQuery.trim(),
      mode: normalizedMode,
      transcript,
    });

    return res.json({
      answer: chatResult.answer,
      mode: normalizedMode,
      usedTranscriptContext: chatResult.usedTranscriptContext,
      contextSource,
      usage: req.chatUsage,
    });
  }),
);

export default router;
