import fs from "fs";
import path from "path";
import os from "os";
import axios from "axios";
import OpenAI from "openai";
import { randomUUID } from "crypto";
import { mkdir, rm, stat } from "fs/promises";
import { env } from "../config/env.js";
import { createDoc, getDoc, updateDoc } from "../utils/firestore.js";
import { isDirectCloudinaryMp4Url, validateVideoRecordForTranscript } from "./video-url.service.js";

const DOWNLOAD_TIMEOUT_MS = 45_000;

const createPublicError = (message, statusCode = 400, code = "TRANSCRIPT_ERROR") => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
};

export const isValidDirectMp4Url = (input) => {
  return isDirectCloudinaryMp4Url(input);
};

const buildTempPaths = () => {
  const baseDir = path.join(os.tmpdir(), "lms-transcripts", randomUUID());
  return {
    baseDir,
    videoPath: path.join(baseDir, "source-video.mp4"),
  };
};

const cleanupDirectory = async (dirPath) => {
  await rm(dirPath, { recursive: true, force: true });
};

const tokenizeForSearch = (input = "") => {
  const words = String(input)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length >= 3);

  return Array.from(new Set(words)).slice(0, 1500);
};

const createTranscriptPayload = (videoId, transcriptText) => ({
  videoId,
  fullText: transcriptText,
  segments: [],
  searchText: String(transcriptText || "").toLowerCase(),
  searchTerms: tokenizeForSearch(transcriptText),
  generatedAt: new Date().toISOString(),
});

export const resolveVideoUrlFromVideoRecord = (video) => {
  const secureUrl = String(video?.secureUrl || "").trim();
  const directCandidate = isValidDirectMp4Url(secureUrl) ? secureUrl : null;

  return {
    videoUrl: directCandidate || null,
    sourceField: directCandidate ? "secureUrl" : null,
  };
};

const downloadVideoToFile = async (videoUrl, outputPath) => {
  if (!isValidDirectMp4Url(videoUrl)) {
    throw createPublicError("Invalid video URL", 422, "INVALID_VIDEO_URL");
  }

  console.log("[Transcript] download start:", { videoUrl, outputPath });

  let response;
  try {
    response = await axios.get(videoUrl, {
      responseType: "stream",
      timeout: DOWNLOAD_TIMEOUT_MS,
      maxRedirects: 5,
      validateStatus: () => true,
      headers: {
        "user-agent": "lms-transcriber/1.0",
        accept: "video/mp4,*/*;q=0.1",
      },
    });
  } catch (error) {
    if (error?.code === "ECONNABORTED") {
      throw createPublicError("Download timeout", 500, "VIDEO_DOWNLOAD_TIMEOUT");
    }

    throw createPublicError(
      `Failed to download video: ${error?.message || "network error"}`,
      500,
      "VIDEO_DOWNLOAD_FAILED",
    );
  }

  if (response.status === 404) {
    throw createPublicError("Video file not found", 404, "VIDEO_FILE_NOT_FOUND");
  }

  if (response.status >= 400) {
    throw createPublicError(`Failed to download video: HTTP ${response.status}`, 500, "VIDEO_DOWNLOAD_FAILED");
  }

  const contentType = String(response.headers["content-type"] || "").toLowerCase();
  if (!contentType.includes("video/mp4")) {
    throw createPublicError("Invalid video URL", 422, "INVALID_VIDEO_URL");
  }

  await new Promise((resolve, reject) => {
    const writer = fs.createWriteStream(outputPath);

    response.data.on("error", (error) => reject(error));
    writer.on("error", (error) => reject(error));
    writer.on("finish", resolve);

    response.data.pipe(writer);
  });

  const fileInfo = await stat(outputPath);
  if (fileInfo.size < 2048) {
    throw createPublicError("Invalid video URL", 422, "INVALID_VIDEO_URL");
  }

  console.log("[Transcript] download end:", { outputPath, size: fileInfo.size });
};

const transcribeWithOpenAI = async (videoPath) => {
  const apiKey = String(env.openaiApiKey || "").trim();
  if (!apiKey) {
    throw createPublicError("OPENAI_API_KEY is missing", 500, "OPENAI_API_KEY_MISSING");
  }

  const client = new OpenAI({ apiKey });

  try {
    console.log("[Transcript] transcription start:", { videoPath });

    const transcription = await client.audio.transcriptions.create({
      file: fs.createReadStream(videoPath),
      model: "gpt-4o-transcribe",
      response_format: "text",
    });

    const transcriptText = typeof transcription === "string"
      ? transcription.trim()
      : String(transcription?.text || "").trim();

    if (!transcriptText) {
      throw createPublicError("Transcription failed: empty transcript", 502, "TRANSCRIPTION_EMPTY");
    }

    console.log("[Transcript] transcription end:", { chars: transcriptText.length });

    return transcriptText;
  } catch (error) {
    if (error?.statusCode || error?.code === "TRANSCRIPTION_EMPTY") {
      throw error;
    }

    throw createPublicError(
      `Transcription failed: ${error?.message || "unknown error"}`,
      502,
      "TRANSCRIPTION_FAILED",
    );
  }
};

export const generateAndStoreTranscript = async (videoId, options = {}) => {
  const { force = false, videoRecord = null, resolvedVideoUrl = "" } = options;

  console.log("[Transcript] pipeline start:", { videoId, force });

  const existing = await getDoc("video_transcripts", videoId);
  if (existing && !force) {
    return {
      generated: false,
      transcriptText: String(existing.fullText || ""),
      transcript: existing,
    };
  }

  const video = videoRecord ?? (await getDoc("videos", videoId));
  if (!video || video.isDeleted) {
    throw createPublicError("Record not found", 404, "VIDEO_NOT_FOUND");
  }

  const recordValidation = validateVideoRecordForTranscript(video);
  const selectedVideoUrl = String(resolvedVideoUrl || recordValidation.secureUrl || "").trim();

  if (!recordValidation.ok || !selectedVideoUrl || !isValidDirectMp4Url(selectedVideoUrl)) {
    await updateDoc("videos", videoId, {
      invalidVideoData: true,
      invalidVideoReason: recordValidation.reason || "invalid_secure_url",
    });
    throw createPublicError("Invalid video URL", 422, "INVALID_VIDEO_URL");
  }

  const tempPaths = buildTempPaths();
  fs.mkdirSync(tempPaths.baseDir, { recursive: true });

  try {
    await updateDoc("videos", videoId, {
      transcriptStatus: "processing",
      transcriptError: null,
      transcriptSourceUrl: selectedVideoUrl,
    });

    await downloadVideoToFile(selectedVideoUrl, tempPaths.videoPath);
    const transcriptText = await transcribeWithOpenAI(tempPaths.videoPath);
    const payload = createTranscriptPayload(videoId, transcriptText);

    const savedTranscript = existing
      ? await updateDoc("video_transcripts", videoId, payload)
      : await createDoc("video_transcripts", payload, videoId);

    await updateDoc("videos", videoId, {
      transcriptStatus: "ready",
      transcriptError: null,
      transcriptUpdatedAt: new Date().toISOString(),
    });

    return {
      generated: true,
      transcriptText,
      transcript: savedTranscript,
    };
  } catch (error) {
    console.error("FULL ERROR:", error);

    if (error?.code === "ENOENT") {
      throw createPublicError("Transcription failed: temporary file error", 500, "TEMP_FILE_ERROR");
    }

    await updateDoc("videos", videoId, {
      transcriptStatus: "failed",
      transcriptError: error instanceof Error ? error.message : "Transcript generation failed",
    });
    throw error;
  } finally {
    await cleanupDirectory(tempPaths.baseDir).catch((cleanupError) => {
      console.error("FULL ERROR:", cleanupError);
    });
  }
};
