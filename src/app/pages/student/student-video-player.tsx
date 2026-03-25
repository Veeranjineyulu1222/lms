import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useParams } from "react-router";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import { Progress } from "../../components/ui/progress";
import { Badge } from "../../components/ui/badge";
import { apiClient } from "../../lib/api-client";

type Video = {
  id: string;
  title: string;
  secureUrl: string;
  durationSec?: number;
  lessonId?: string;
};

type VideoProgress = {
  resumeAt: number;
  antiSkipPassed: boolean;
  watchedSeconds: number;
  totalSeconds: number;
  completed: boolean;
};

type TranscriptSegment = {
  text: string;
  startTime: number;
  endTime: number;
};

type TranscriptData = {
  videoId: string;
  fullText: string;
  segments: TranscriptSegment[];
};

type ChatMode = "explain" | "summary" | "doubt";

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
};

const isEmbeddableIframeUrl = (url: string) => {
  const lower = url.toLowerCase();
  return lower.includes("youtube.com") || lower.includes("youtu.be") || lower.includes("vimeo.com");
};

const PROGRESS_SYNC_INTERVAL_SEC = 5;
const MAX_ALLOWED_PLAYBACK_RATE = 2;
const MAX_SEEK_VIOLATIONS_BEFORE_BLOCK = 5;

const formatTime = (seconds: number) => {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

const asProgress = (value: unknown): VideoProgress => {
  const item = value as Partial<VideoProgress> | null;
  return {
    resumeAt: Number(item?.resumeAt ?? 0),
    antiSkipPassed: Boolean(item?.antiSkipPassed ?? false),
    watchedSeconds: Number(item?.watchedSeconds ?? 0),
    totalSeconds: Number(item?.totalSeconds ?? 0),
    completed: Boolean(item?.completed ?? false),
  };
};

export function StudentVideoPlayer() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const videoIdFromQuery = searchParams.get("videoId") || "";

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const maxWatchedRef = useRef(0);
  const lastSyncedRef = useRef(0);
  const initialResumeAppliedRef = useRef(false);
  const allowProgrammaticSeekRef = useRef(false);
  const lastGuardMessageAtRef = useRef(0);

  const [videos, setVideos] = useState<Video[]>([]);
  const [currentVideoId, setCurrentVideoId] = useState("");
  const [currentProgress, setCurrentProgress] = useState<VideoProgress | null>(null);
  const [antiSkipStatus, setAntiSkipStatus] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [violationCount, setViolationCount] = useState(0);
  const [hardBlocked, setHardBlocked] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentPlaybackTime, setCurrentPlaybackTime] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptData | null>(null);
  const [transcriptLoading, setTranscriptLoading] = useState(false);
  const [transcriptError, setTranscriptError] = useState("");
  const [transcriptSearchQuery, setTranscriptSearchQuery] = useState("");
  const [transcriptMatches, setTranscriptMatches] = useState<TranscriptSegment[]>([]);
  const [chatMode, setChatMode] = useState<ChatMode>("explain");
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        if (!id) return;
        const data = await apiClient.get(`/videos/course/${id}`);
        const list = Array.isArray(data) ? data : [];
        setVideos(list);

        if (videoIdFromQuery && list.some((video) => video.id === videoIdFromQuery)) {
          setCurrentVideoId(videoIdFromQuery);
        } else if (list.length) {
          setCurrentVideoId(list[0].id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load videos");
      }
    };

    load();
  }, [id, videoIdFromQuery]);

  const currentVideo = useMemo(
    () => videos.find((video) => video.id === currentVideoId) ?? null,
    [videos, currentVideoId],
  );

  const watchPercent = useMemo(() => {
    const watched = currentProgress?.watchedSeconds ?? 0;
    const total = currentProgress?.totalSeconds || currentVideo?.durationSec || 0;
    if (!total) return 0;
    return Math.min(100, (watched / total) * 100);
  }, [currentProgress, currentVideo?.durationSec]);

  const canSwitchLessons = useMemo(() => {
    if (!currentVideo) return true;
    if (isEmbeddableIframeUrl(currentVideo.secureUrl)) return true;
    return Boolean(currentProgress?.antiSkipPassed);
  }, [currentVideo, currentProgress?.antiSkipPassed]);

  const persistProgress = async (
    watchedSeconds: number,
    totalSeconds: number,
    completed = false,
    antiSkipPassed = false,
  ) => {
    if (!currentVideo) return;

    const safeTotal = Math.max(1, totalSeconds || currentVideo.durationSec || 1);
    const safeWatched = Math.min(Math.max(0, watchedSeconds), safeTotal);

    setSyncing(true);
    try {
      const response = await apiClient.post("/videos/progress", {
        videoId: currentVideo.id,
        lessonId: currentVideo.lessonId || currentVideo.id,
        watchedSeconds: safeWatched,
        totalSeconds: safeTotal,
        completed,
        antiSkipPassed,
      });

      const next = asProgress(response);
      setCurrentProgress(next);
      lastSyncedRef.current = safeWatched;
      maxWatchedRef.current = Math.max(maxWatchedRef.current, safeWatched);
    } finally {
      setSyncing(false);
    }
  };

  const validateAntiSkip = async (watchedSeconds: number, totalSeconds: number) => {
    if (!currentVideo) return false;

    const response = (await apiClient.post(`/videos/${currentVideo.id}/anti-skip-check`, {
      watchedSeconds,
      totalSeconds,
    })) as { antiSkipPassed?: boolean };

    const passed = Boolean(response?.antiSkipPassed);
    if (passed) {
      setAntiSkipStatus("Video progress verified. You can move to the next lesson.");
    } else {
      setAntiSkipStatus("Watch at least 90% to unlock the next lesson.");
    }

    return passed;
  };

  const logViolation = async (
    type: "seek_ahead" | "playback_rate" | "lesson_switch",
    payload: {
      attemptedSeconds?: number;
      maxAllowedSeconds?: number;
      playbackRate?: number;
      note?: string;
    } = {},
  ) => {
    if (!currentVideo) return;

    try {
      await apiClient.post("/activity/log", {
        action: "anti_skip_violation",
        entityType: "video",
        entityId: currentVideo.id,
        meta: {
          ...payload,
          type,
          courseId: id || null,
        },
      });
    } catch {
      // Keep UI responsive even if logging fails.
    }
  };

  useEffect(() => {
    const loadProgress = async () => {
      if (!currentVideoId) return;
      initialResumeAppliedRef.current = false;
      setAntiSkipStatus("");
      setViolationCount(0);
      setHardBlocked(false);

      try {
        const progressData = await apiClient.get(`/videos/progress/${currentVideoId}`);
        const parsed = asProgress(progressData);
        setCurrentProgress(parsed);
        maxWatchedRef.current = parsed.watchedSeconds || parsed.resumeAt || 0;
        lastSyncedRef.current = parsed.watchedSeconds || parsed.resumeAt || 0;

        if (parsed.antiSkipPassed) {
          setAntiSkipStatus("Video progress verified. You can move to the next lesson.");
        }
      } catch {
        setCurrentProgress(null);
        maxWatchedRef.current = 0;
        lastSyncedRef.current = 0;
      }
    };

    void loadProgress();
  }, [currentVideoId]);

  useEffect(() => {
    const loadTranscript = async () => {
      if (!currentVideoId) {
        setTranscript(null);
        setTranscriptMatches([]);
        return;
      }

      setTranscriptLoading(true);
      setTranscriptError("");
      setTranscriptMatches([]);
      setTranscriptSearchQuery("");
      setChatHistory([]);
      setChatError("");

      try {
        const data = await apiClient.get(`/transcript/${currentVideoId}`);
        setTranscript({
          videoId: String(data?.videoId ?? currentVideoId),
          fullText: String(data?.fullText ?? ""),
          segments: Array.isArray(data?.segments)
            ? data.segments.map((segment: Partial<TranscriptSegment>) => ({
                text: String(segment?.text ?? "").trim(),
                startTime: Number(segment?.startTime ?? 0),
                endTime: Number(segment?.endTime ?? 0),
              }))
            : [],
        });
      } catch (err) {
        setTranscript(null);
        setTranscriptError(err instanceof Error ? err.message : "Transcript is not available yet.");
      } finally {
        setTranscriptLoading(false);
      }
    };

    void loadTranscript();
  }, [currentVideoId]);

  const handleLoadedMetadata = async () => {
    if (!videoRef.current || !currentVideo) return;

    if (!initialResumeAppliedRef.current && currentProgress?.resumeAt) {
      const resumeAt = Math.min(currentProgress.resumeAt, Math.max(0, videoRef.current.duration - 1));
      allowProgrammaticSeekRef.current = true;
      videoRef.current.currentTime = resumeAt;
      initialResumeAppliedRef.current = true;
      setAntiSkipStatus(`Resuming from ${Math.floor(resumeAt)}s.`);
    }
  };

  const handleTimeUpdate = async () => {
    if (!videoRef.current || !currentVideo) return;

    const currentTime = videoRef.current.currentTime;
    const totalSeconds = videoRef.current.duration || currentVideo.durationSec || 1;
    setCurrentPlaybackTime(currentTime);

    maxWatchedRef.current = Math.max(maxWatchedRef.current, currentTime);
    setCurrentProgress((prev) => ({
      resumeAt: currentTime,
      watchedSeconds: Math.max(prev?.watchedSeconds ?? 0, currentTime),
      totalSeconds,
      antiSkipPassed: prev?.antiSkipPassed ?? false,
      completed: prev?.completed ?? false,
    }));

    if (currentTime - lastSyncedRef.current >= PROGRESS_SYNC_INTERVAL_SEC) {
      await persistProgress(currentTime, totalSeconds, false, currentProgress?.antiSkipPassed ?? false);
    }
  };

  const handleSeeking = () => {
    if (!videoRef.current || !currentVideo) return;

    if (allowProgrammaticSeekRef.current) {
      allowProgrammaticSeekRef.current = false;
      return;
    }

    if (hardBlocked) {
      allowProgrammaticSeekRef.current = true;
      videoRef.current.currentTime = Math.max(0, maxWatchedRef.current);
      return;
    }

    const nextTime = videoRef.current.currentTime;
    const maxAllowed = maxWatchedRef.current;
    const seekDelta = Math.abs(nextTime - maxAllowed);

    if (seekDelta > 0.8) {
      allowProgrammaticSeekRef.current = true;
      videoRef.current.currentTime = Math.max(0, maxAllowed);
      setAntiSkipStatus("You can't skip the video. Continue watching in sequence.");
      void logViolation("seek_ahead", {
        attemptedSeconds: nextTime,
        maxAllowedSeconds: maxAllowed,
      });

      setViolationCount((previous) => {
        const next = previous + 1;
        if (next >= MAX_SEEK_VIOLATIONS_BEFORE_BLOCK) {
          setHardBlocked(true);
          setError("Playback blocked due to repeated skip attempts. Reload to continue.");
          if (videoRef.current) {
            videoRef.current.pause();
          }
        }
        return next;
      });
    }
  };

  const guardVideoInteraction = () => {
    if (!isPlaying || hardBlocked || !videoRef.current) {
      return;
    }

    const now = Date.now();
    if (now - lastGuardMessageAtRef.current < 1200) {
      return;
    }

    lastGuardMessageAtRef.current = now;
    setAntiSkipStatus("You can't skip the video while it is playing.");
  };

  const togglePlayback = async () => {
    if (!videoRef.current || hardBlocked) {
      return;
    }

    try {
      if (videoRef.current.paused) {
        await videoRef.current.play();
      } else {
        videoRef.current.pause();
      }
    } catch {
      setAntiSkipStatus("Unable to control playback. Check browser media permissions.");
    }
  };

  useEffect(() => {
    const pauseOnFocusLoss = () => {
      if (!videoRef.current || videoRef.current.paused) {
        return;
      }

      videoRef.current.pause();
      setAntiSkipStatus("Video paused because you changed tabs/windows.");
    };

    document.addEventListener("visibilitychange", pauseOnFocusLoss);
    window.addEventListener("blur", pauseOnFocusLoss);

    return () => {
      document.removeEventListener("visibilitychange", pauseOnFocusLoss);
      window.removeEventListener("blur", pauseOnFocusLoss);
    };
  }, []);

  const handleRateChange = () => {
    if (!videoRef.current) return;

    const rate = videoRef.current.playbackRate;
    if (rate > MAX_ALLOWED_PLAYBACK_RATE) {
      videoRef.current.playbackRate = MAX_ALLOWED_PLAYBACK_RATE;
      setAntiSkipStatus(`Playback speed limited to ${MAX_ALLOWED_PLAYBACK_RATE}x for fair learning.`);
      void logViolation("playback_rate", { playbackRate: rate });
    }
  };

  const handleEnded = async () => {
    if (!videoRef.current || !currentVideo) return;

    const watchedSeconds = Math.max(maxWatchedRef.current, videoRef.current.currentTime);
    const totalSeconds = videoRef.current.duration || currentVideo.durationSec || 1;
    const passed = await validateAntiSkip(watchedSeconds, totalSeconds);

    await persistProgress(watchedSeconds, totalSeconds, passed, passed);
  };

  const handleLessonSelect = (videoId: string) => {
    if (videoId === currentVideoId) return;
    if (hardBlocked) {
      setError("Playback is blocked due to anti-skip violations.");
      return;
    }

    if (!canSwitchLessons) {
      setError("Complete anti-skip check for the current lesson before switching.");
      void logViolation("lesson_switch", {
        note: "Student attempted switching lessons before anti-skip verification",
      });
      return;
    }

    setError("");
    setCurrentVideoId(videoId);
  };

  const activeTranscriptIndex = useMemo(() => {
    if (!transcript?.segments?.length) {
      return -1;
    }

    return transcript.segments.findIndex(
      (segment) => currentPlaybackTime >= segment.startTime && currentPlaybackTime <= segment.endTime,
    );
  }, [transcript, currentPlaybackTime]);

  const seekToTimestamp = (startTime: number) => {
    if (!videoRef.current || isEmbeddableIframeUrl(currentVideo?.secureUrl || "")) {
      return;
    }

    allowProgrammaticSeekRef.current = true;
    videoRef.current.currentTime = Math.max(0, startTime);
    setCurrentPlaybackTime(Math.max(0, startTime));
  };

  const searchTranscript = async () => {
    const query = transcriptSearchQuery.trim();
    if (!query) {
      setTranscriptMatches([]);
      return;
    }

    try {
      const response = await apiClient.get(
        `/search-transcript?query=${encodeURIComponent(query)}&videoId=${encodeURIComponent(currentVideoId)}`,
      );

      const firstResult = Array.isArray(response?.results) ? response.results[0] : null;
      const matches = Array.isArray(firstResult?.matches)
        ? firstResult.matches.map((match: Partial<TranscriptSegment>) => ({
            text: String(match?.text ?? "").trim(),
            startTime: Number(match?.startTime ?? 0),
            endTime: Number(match?.endTime ?? 0),
          }))
        : [];

      setTranscriptMatches(matches);
    } catch (err) {
      setTranscriptMatches([]);
      setTranscriptError(err instanceof Error ? err.message : "Transcript search failed");
    }
  };

  const submitChat = async () => {
    const question = chatInput.trim();
    if (!question) return;

    setChatLoading(true);
    setChatError("");

    try {
      setChatHistory((prev) => [...prev, { role: "user", text: question }]);
      setChatInput("");

      const response = await apiClient.post("/chat", {
        userQuery: question,
        videoId: currentVideoId || undefined,
        mode: chatMode,
      });

      setChatHistory((prev) => [...prev, { role: "assistant", text: String(response?.answer ?? "") }]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Chat request failed");
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <DashboardLayout role="student">
      <div className="p-8 space-y-6">
        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="bg-card rounded-xl border border-border shadow-sm p-6 space-y-4">
          <h2 className="text-2xl">{currentVideo?.title ?? "Course Video"}</h2>

          {!currentVideo && (
            <p className="text-muted-foreground">No videos are available for this course yet.</p>
          )}

          {currentVideo && (
            <div className="rounded-lg overflow-hidden border border-border bg-black">
              {isEmbeddableIframeUrl(currentVideo.secureUrl) ? (
                <div className="space-y-3 p-4 bg-background">
                  <iframe
                    src={currentVideo.secureUrl}
                    className="w-full h-[520px]"
                    allow="autoplay; fullscreen"
                    title={currentVideo.title}
                  />
                  <p className="text-sm text-amber-600">
                    Anti-skip enforcement is limited for embedded sources. Use uploaded videos for strict tracking.
                  </p>
                </div>
              ) : (
                <div className="relative" onMouseMove={guardVideoInteraction}>
                  <video
                    ref={videoRef}
                    src={currentVideo.secureUrl}
                    controls={false}
                    className="w-full h-[520px] bg-black"
                    onLoadedMetadata={handleLoadedMetadata}
                    onTimeUpdate={() => void handleTimeUpdate()}
                    onSeeking={handleSeeking}
                    onRateChange={handleRateChange}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => {
                      setIsPlaying(false);
                      void handleEnded();
                    }}
                  />
                  {isPlaying && !hardBlocked && !currentProgress?.antiSkipPassed && (
                    <div
                      className="absolute inset-0 cursor-not-allowed"
                      onMouseMove={guardVideoInteraction}
                      onClick={guardVideoInteraction}
                      onContextMenu={(event) => event.preventDefault()}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {!isEmbeddableIframeUrl(currentVideo?.secureUrl || "") && currentVideo && (
            <div className="flex items-center gap-2">
              <Button type="button" onClick={() => void togglePlayback()} disabled={hardBlocked}>
                {isPlaying ? "Pause" : "Play"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Direct seeking is disabled until anti-skip verification passes.
              </p>
            </div>
          )}

          {!isEmbeddableIframeUrl(currentVideo?.secureUrl || "") && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">Anti-skip progress</p>
                <Badge variant={currentProgress?.antiSkipPassed ? "default" : "outline"}>
                  {currentProgress?.antiSkipPassed ? "Verified" : `${watchPercent.toFixed(0)}% watched`}
                </Badge>
              </div>
              <Progress value={watchPercent} />
              {antiSkipStatus && <p className="text-sm text-muted-foreground">{antiSkipStatus}</p>}
              {syncing && <p className="text-xs text-muted-foreground">Syncing progress...</p>}
              <p className="text-xs text-muted-foreground">
                Violations: {violationCount}/{MAX_SEEK_VIOLATIONS_BEFORE_BLOCK}
              </p>
            </div>
          )}
        </div>

        <div className="bg-card rounded-xl border border-border shadow-sm p-6">
          <h3 className="text-lg mb-4">Lessons</h3>
          <div className="space-y-2">
            {videos.map((video) => (
              <button
                key={video.id}
                type="button"
                className={`w-full text-left p-3 rounded-lg border ${
                  video.id === currentVideoId ? "border-primary bg-primary/5" : "border-border"
                }`}
                onClick={() => handleLessonSelect(video.id)}
              >
                <div className="font-medium">{video.title}</div>
                <div className="text-sm text-muted-foreground">{video.durationSec ?? 0} sec</div>
              </button>
            ))}
            {!videos.length && <p className="text-sm text-muted-foreground">No lessons yet.</p>}
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
          <div className="bg-card rounded-xl border border-border shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg">Transcript</h3>
              {!isEmbeddableIframeUrl(currentVideo?.secureUrl || "") && (
                <p className="text-xs text-muted-foreground">Current: {formatTime(currentPlaybackTime)}</p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                value={transcriptSearchQuery}
                onChange={(event) => setTranscriptSearchQuery(event.target.value)}
                placeholder="Search transcript keyword"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              <Button type="button" variant="outline" onClick={() => void searchTranscript()}>
                Search
              </Button>
            </div>

            {transcriptLoading && <p className="text-sm text-muted-foreground">Loading transcript...</p>}
            {transcriptError && <p className="text-sm text-destructive">{transcriptError}</p>}

            {!!transcriptMatches.length && (
              <div className="space-y-2 rounded-lg border border-border p-3">
                <p className="text-sm font-medium">Search matches</p>
                <div className="space-y-2 max-h-36 overflow-y-auto">
                  {transcriptMatches.map((segment, index) => (
                    <button
                      key={`${segment.startTime}-${index}`}
                      type="button"
                      className="w-full text-left rounded-md border border-border p-2 hover:bg-accent"
                      onClick={() => seekToTimestamp(segment.startTime)}
                    >
                      <p className="text-xs text-muted-foreground">
                        {formatTime(segment.startTime)} - {formatTime(segment.endTime)}
                      </p>
                      <p className="text-sm">{segment.text}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {(transcript?.segments ?? []).map((segment, index) => (
                <button
                  key={`${segment.startTime}-${segment.endTime}-${index}`}
                  type="button"
                  className={`w-full text-left rounded-md border p-2 transition-colors ${
                    activeTranscriptIndex === index
                      ? "border-primary bg-primary/10"
                      : "border-border hover:bg-accent"
                  }`}
                  onClick={() => seekToTimestamp(segment.startTime)}
                >
                  <p className="text-xs text-muted-foreground">
                    {formatTime(segment.startTime)} - {formatTime(segment.endTime)}
                  </p>
                  <p className="text-sm">{segment.text}</p>
                </button>
              ))}

              {!transcriptLoading && !(transcript?.segments?.length ?? 0) && !transcriptError && (
                <p className="text-sm text-muted-foreground">
                  Transcript is not generated yet for this video.
                </p>
              )}
            </div>
          </div>

          <div className="bg-card rounded-xl border border-border shadow-sm p-6 space-y-4">
            <h3 className="text-lg">AI Assistant</h3>

            <div className="flex flex-wrap gap-2">
              {([
                { value: "explain", label: "Explain this video" },
                { value: "doubt", label: "Ask doubt" },
                { value: "summary", label: "Summarize" },
              ] as const).map((item) => (
                <Button
                  key={item.value}
                  type="button"
                  variant={chatMode === item.value ? "default" : "outline"}
                  onClick={() => setChatMode(item.value)}
                >
                  {item.label}
                </Button>
              ))}
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto rounded-lg border border-border p-3 bg-background">
              {chatHistory.map((message, index) => (
                <div key={`${message.role}-${index}`} className="space-y-1">
                  <p className="text-xs uppercase text-muted-foreground">{message.role}</p>
                  <p className="text-sm whitespace-pre-wrap">{message.text}</p>
                </div>
              ))}
              {!chatHistory.length && (
                <p className="text-sm text-muted-foreground">
                  Ask questions about this video. Responses use transcript context when available.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <textarea
                value={chatInput}
                onChange={(event) => setChatInput(event.target.value)}
                placeholder="Type your question"
                rows={4}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              <div className="flex items-center justify-between gap-2">
                {chatError && <p className="text-sm text-destructive">{chatError}</p>}
                <Button type="button" onClick={() => void submitChat()} disabled={chatLoading}>
                  {chatLoading ? "Thinking..." : "Send"}
                </Button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <Button type="button" variant="outline" onClick={() => window.history.back()}>
            Back
          </Button>
        </div>
      </div>
    </DashboardLayout>
  );
}
