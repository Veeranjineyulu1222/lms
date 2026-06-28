import { useEffect, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { apiClient } from "../../lib/api-client";
import { toast } from "sonner";

type Course = {
  id: string;
  title: string;
  description: string;
  category: string;
  price: number;
  isFree: boolean;
  status: "draft" | "published";
};

type Video = {
  id: string;
  title: string;
  secureUrl: string;
  durationSec?: number;
  transcriptStatus?: "processing" | "ready" | "failed";
  transcriptError?: string | null;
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

const getTranscriptBadgeClasses = (status?: string) => {
  if (status === "ready") return "bg-green-100 text-green-800 border-green-300";
  if (status === "processing") return "bg-amber-100 text-amber-800 border-amber-300";
  if (status === "failed") return "bg-red-100 text-red-800 border-red-300";
  return "bg-muted text-muted-foreground border-border";
};

const formatTime = (seconds: number) => {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

export function InstructorCourses() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Web Development");
  const [price, setPrice] = useState("0");
  const [status, setStatus] = useState<"draft" | "published">("published");

  const [videoCourseId, setVideoCourseId] = useState("");
  const [videoTitle, setVideoTitle] = useState("");
  const [videoDurationSec, setVideoDurationSec] = useState("0");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [videos, setVideos] = useState<Video[]>([]);
  const [editVideo, setEditVideo] = useState<Record<string, { title: string; durationSec: string; secureUrl: string }>>({});
  const [transcriptLoadingByVideo, setTranscriptLoadingByVideo] = useState<Record<string, boolean>>({});
  const [transcriptViewerByVideo, setTranscriptViewerByVideo] = useState<Record<string, boolean>>({});
  const [transcriptByVideo, setTranscriptByVideo] = useState<Record<string, TranscriptData>>({});
  const [transcriptSearchByVideo, setTranscriptSearchByVideo] = useState<Record<string, string>>({});
  const [transcriptSearchResultsByVideo, setTranscriptSearchResultsByVideo] = useState<Record<string, TranscriptSegment[]>>({});

  const fetchCourses = async () => {
    try {
      const data = await apiClient.get("/users/instructor/my-courses");
      const list = Array.isArray(data) ? data : [];
      setCourses(list);
      if (!videoCourseId && list.length > 0) {
        setVideoCourseId(list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load courses");
    }
  };

  useEffect(() => {
    fetchCourses();
  }, []);

  useEffect(() => {
    const fetchVideos = async () => {
      if (!videoCourseId) {
        setVideos([]);
        return;
      }
      try {
        const data = await apiClient.get(`/videos/course/${videoCourseId}`);
        const list = Array.isArray(data) ? data : [];
        setVideos(list);
        const mapped: Record<string, { title: string; durationSec: string; secureUrl: string }> = {};
        list.forEach((video) => {
          mapped[video.id] = {
            title: video.title || "",
            durationSec: String(video.durationSec ?? 0),
            secureUrl: video.secureUrl || "",
          };
        });
        setEditVideo(mapped);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load videos");
      }
    };

    fetchVideos();
  }, [videoCourseId]);

  const refreshVideos = async () => {
    if (!videoCourseId) {
      setVideos([]);
      return;
    }

    const data = await apiClient.get(`/videos/course/${videoCourseId}`);
    const list = Array.isArray(data) ? data : [];
    setVideos(list);
    const mapped: Record<string, { title: string; durationSec: string; secureUrl: string }> = {};
    list.forEach((video) => {
      mapped[video.id] = {
        title: video.title || "",
        durationSec: String(video.durationSec ?? 0),
        secureUrl: video.secureUrl || "",
      };
    });
    setEditVideo(mapped);
  };

  const handleCreateCourse = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await apiClient.post("/courses", {
        title,
        description,
        category,
        price: Number(price || 0),
        isFree: Number(price || 0) === 0,
        status,
      });

      setTitle("");
      setDescription("");
      setCategory("Web Development");
      setPrice("0");
      setStatus("published");
      setSuccess("Course created successfully");
      toast.success("Course created successfully");
      await fetchCourses();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create course";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleUploadVideo = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!videoCourseId || (!videoFile && !videoUrl.trim())) {
      setError("Please select a course and provide either video file or video URL");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      if (videoUrl.trim()) {
        await apiClient.post("/videos/upload", {
          courseId: videoCourseId,
          title: videoTitle || "External Video",
          durationSec: Number(videoDurationSec || 0),
          videoUrl: videoUrl.trim(),
        });
      } else if (videoFile) {
        const formData = new FormData();
        formData.append("video", videoFile);
        formData.append("courseId", videoCourseId);
        formData.append("title", videoTitle || videoFile.name);
        formData.append("durationSec", videoDurationSec || "0");
        await apiClient.post("/videos/upload", formData);
      }

      setVideoTitle("");
      setVideoDurationSec("0");
      setVideoFile(null);
      setVideoUrl("");
      setSuccess("Video uploaded successfully. Transcript generation started in background.");
      toast.success("Video uploaded. Transcript generation started.");
      await refreshVideos();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to upload video";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateVideo = async (videoId: string) => {
    const draft = editVideo[videoId];
    if (!draft) return;
    try {
      setLoading(true);
      setError("");
      await apiClient.patch(`/videos/${videoId}`, {
        title: draft.title,
        durationSec: Number(draft.durationSec || 0),
        secureUrl: draft.secureUrl,
      });
      setSuccess("Video updated successfully");
      toast.success("Video updated successfully");
      await refreshVideos();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to update video";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    try {
      setLoading(true);
      setError("");
      await apiClient.delete(`/videos/${videoId}`);
      setSuccess("Video deleted successfully");
      toast.success("Video deleted successfully");
      await refreshVideos();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete video";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateTranscript = async (videoId: string) => {
    setError("");
    setSuccess("");
    setTranscriptLoadingByVideo((prev) => ({ ...prev, [videoId]: true }));

    try {
      const response = await apiClient.post(`/generate-transcript/${videoId}`);
      const generated = Boolean(response?.generated);
      setSuccess(generated ? "Transcript generated successfully" : "Transcript already exists");
      toast.success(generated ? "Transcript generated successfully" : "Transcript already exists");
      await refreshVideos();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to generate transcript";
      setError(message);
      toast.error(message);
    } finally {
      setTranscriptLoadingByVideo((prev) => ({ ...prev, [videoId]: false }));
    }
  };

  const toggleTranscriptViewer = async (videoId: string) => {
    const isOpen = Boolean(transcriptViewerByVideo[videoId]);
    if (isOpen) {
      setTranscriptViewerByVideo((prev) => ({ ...prev, [videoId]: false }));
      return;
    }

    setTranscriptViewerByVideo((prev) => ({ ...prev, [videoId]: true }));

    if (transcriptByVideo[videoId]) {
      return;
    }

    setTranscriptLoadingByVideo((prev) => ({ ...prev, [videoId]: true }));
    try {
      const data = await apiClient.get(`/transcript/${videoId}`);
      setTranscriptByVideo((prev) => ({
        ...prev,
        [videoId]: {
          videoId: String(data?.videoId ?? videoId),
          fullText: String(data?.fullText ?? ""),
          segments: Array.isArray(data?.segments)
            ? data.segments.map((segment: Partial<TranscriptSegment>) => ({
                text: String(segment?.text ?? ""),
                startTime: Number(segment?.startTime ?? 0),
                endTime: Number(segment?.endTime ?? 0),
              }))
            : [],
        },
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load transcript";
      setError(message);
      toast.error(message);
      setTranscriptViewerByVideo((prev) => ({ ...prev, [videoId]: false }));
    } finally {
      setTranscriptLoadingByVideo((prev) => ({ ...prev, [videoId]: false }));
    }
  };

  const searchTranscript = async (videoId: string) => {
    const query = String(transcriptSearchByVideo[videoId] ?? "").trim();
    if (!query) {
      setTranscriptSearchResultsByVideo((prev) => ({ ...prev, [videoId]: [] }));
      return;
    }

    setTranscriptLoadingByVideo((prev) => ({ ...prev, [videoId]: true }));
    try {
      const data = await apiClient.get(
        `/search-transcript?query=${encodeURIComponent(query)}&videoId=${encodeURIComponent(videoId)}`,
      );

      const first = Array.isArray(data?.results) ? data.results[0] : null;
      const matches = Array.isArray(first?.matches)
        ? first.matches.map((segment: Partial<TranscriptSegment>) => ({
            text: String(segment?.text ?? ""),
            startTime: Number(segment?.startTime ?? 0),
            endTime: Number(segment?.endTime ?? 0),
          }))
        : [];

      setTranscriptSearchResultsByVideo((prev) => ({ ...prev, [videoId]: matches }));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Transcript search failed";
      setError(message);
      toast.error(message);
    } finally {
      setTranscriptLoadingByVideo((prev) => ({ ...prev, [videoId]: false }));
    }
  };

  return (
    <DashboardLayout role="instructor">
      <div className="p-8 space-y-8">
        <div>
          <h1 className="text-3xl mb-2">My Courses</h1>
          <p className="text-muted-foreground">Create published courses and upload course videos</p>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {success && <p className="text-sm text-green-600">{success}</p>}

        <div className="bg-card rounded-xl p-6 border border-border shadow-sm">
          <h3 className="text-lg mb-6">Create Course</h3>
          <form className="space-y-6" onSubmit={handleCreateCourse}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm">Course Title</label>
                <Input value={title} onChange={(event) => setTitle(event.target.value)} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm">Category</label>
                <Input value={category} onChange={(event) => setCategory(event.target.value)} required />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm">Description</label>
              <textarea
                className="w-full h-28 px-4 py-3 rounded-lg border border-border bg-input-background resize-none"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm">Price</label>
                <Input type="number" min={0} value={price} onChange={(event) => setPrice(event.target.value)} />
              </div>
              <div className="space-y-2">
                <label className="text-sm">Visibility</label>
                <select
                  className="w-full h-10 px-3 rounded-lg border border-border bg-input-background"
                  value={status}
                  onChange={(event) => setStatus(event.target.value as "draft" | "published")}
                >
                  <option value="published">Published (Visible to students)</option>
                  <option value="draft">Draft (Hidden)</option>
                </select>
              </div>
            </div>

            <Button type="submit" disabled={loading}>{loading ? "Saving..." : "Create Course"}</Button>
          </form>
        </div>

        <div className="bg-card rounded-xl p-6 border border-border shadow-sm">
          <h3 className="text-lg mb-6">Upload Video To Course</h3>
          <form className="space-y-6" onSubmit={handleUploadVideo}>
            <div className="space-y-2">
              <label className="text-sm">Course</label>
              <select
                className="w-full h-10 px-3 rounded-lg border border-border bg-input-background"
                value={videoCourseId}
                onChange={(event) => setVideoCourseId(event.target.value)}
                required
              >
                <option value="">Select course</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>{course.title}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm">Video Title</label>
                <Input value={videoTitle} onChange={(event) => setVideoTitle(event.target.value)} />
              </div>
              <div className="space-y-2">
                <label className="text-sm">Duration (seconds)</label>
                <Input
                  type="number"
                  min={0}
                  value={videoDurationSec}
                  onChange={(event) => setVideoDurationSec(event.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm">Video URL (optional)</label>
              <Input
                type="url"
                placeholder="https://..."
                value={videoUrl}
                onChange={(event) => setVideoUrl(event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm">Video File (optional if URL is set)</label>
              <Input
                type="file"
                accept="video/*"
                onChange={(event) => setVideoFile(event.target.files?.[0] ?? null)}
              />
            </div>

            <Button type="submit" disabled={loading}>{loading ? "Uploading..." : "Upload Video"}</Button>
          </form>

          <div className="mt-8 space-y-4">
            <h4 className="text-base">Course Videos (CRUD)</h4>
            {videos.map((video) => (
              <div key={video.id} className="border border-border rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm text-muted-foreground">Video ID: {video.id}</p>
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${getTranscriptBadgeClasses(
                      video.transcriptStatus,
                    )}`}
                  >
                    Transcript: {video.transcriptStatus || "not-generated"}
                  </span>
                </div>
                <Input
                  placeholder="Title"
                  value={editVideo[video.id]?.title ?? ""}
                  onChange={(event) =>
                    setEditVideo((prev) => ({
                      ...prev,
                      [video.id]: { ...(prev[video.id] || {}), title: event.target.value },
                    }))
                  }
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Input
                    type="number"
                    placeholder="Duration sec"
                    value={editVideo[video.id]?.durationSec ?? "0"}
                    onChange={(event) =>
                      setEditVideo((prev) => ({
                        ...prev,
                        [video.id]: { ...(prev[video.id] || {}), durationSec: event.target.value },
                      }))
                    }
                  />
                  <Input
                    placeholder="Video URL"
                    value={editVideo[video.id]?.secureUrl ?? ""}
                    onChange={(event) =>
                      setEditVideo((prev) => ({
                        ...prev,
                        [video.id]: { ...(prev[video.id] || {}), secureUrl: event.target.value },
                      }))
                    }
                  />
                </div>
                {video.transcriptStatus === "failed" && video.transcriptError && (
                  <p className="text-xs text-destructive">Transcript error: {video.transcriptError}</p>
                )}
                <div className="flex gap-2">
                  <Button type="button" variant="outline" disabled={loading} onClick={() => handleUpdateVideo(video.id)}>
                    Update
                  </Button>
                  <Button type="button" variant="destructive" disabled={loading} onClick={() => handleDeleteVideo(video.id)}>
                    Delete
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={Boolean(transcriptLoadingByVideo[video.id])}
                    onClick={() => void handleGenerateTranscript(video.id)}
                  >
                    {transcriptLoadingByVideo[video.id] ? "Generating..." : "Generate Transcript"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={Boolean(transcriptLoadingByVideo[video.id])}
                    onClick={() => void toggleTranscriptViewer(video.id)}
                  >
                    {transcriptViewerByVideo[video.id] ? "Hide Transcript" : "View Transcript"}
                  </Button>
                </div>

                {transcriptViewerByVideo[video.id] && (
                  <div className="rounded-lg border border-border p-3 space-y-3 bg-background/40">
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="Search transcript"
                        value={transcriptSearchByVideo[video.id] ?? ""}
                        onChange={(event) =>
                          setTranscriptSearchByVideo((prev) => ({
                            ...prev,
                            [video.id]: event.target.value,
                          }))
                        }
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={Boolean(transcriptLoadingByVideo[video.id])}
                        onClick={() => void searchTranscript(video.id)}
                      >
                        {transcriptLoadingByVideo[video.id] ? "Searching..." : "Search"}
                      </Button>
                    </div>

                    {!!(transcriptSearchResultsByVideo[video.id] ?? []).length && (
                      <div className="space-y-2">
                        {(transcriptSearchResultsByVideo[video.id] ?? []).map((segment, index) => (
                          <div key={`${video.id}-match-${index}`} className="rounded-md border border-border p-2">
                            <p className="text-xs text-muted-foreground">
                              {formatTime(segment.startTime)} - {formatTime(segment.endTime)}
                            </p>
                            <p className="text-sm">{segment.text}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="max-h-64 overflow-y-auto rounded-md border border-border p-2">
                      {(transcriptByVideo[video.id]?.segments ?? []).map((segment, index) => (
                        <div key={`${video.id}-segment-${index}`} className="mb-2 rounded-md border border-border p-2">
                          <p className="text-xs text-muted-foreground">
                            {formatTime(segment.startTime)} - {formatTime(segment.endTime)}
                          </p>
                          <p className="text-sm">{segment.text}</p>
                        </div>
                      ))}

                      {!(transcriptByVideo[video.id]?.segments?.length ?? 0) && (
                        <p className="text-sm text-muted-foreground">
                          Transcript is not available yet for this video.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {!videos.length && <p className="text-sm text-muted-foreground">No videos uploaded yet for this course.</p>}
          </div>
        </div>

        <div>
          <h3 className="text-lg mb-6">Your Courses</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {courses.map((course) => (
              <div key={course.id} className="bg-card rounded-xl border border-border shadow-sm p-6">
                <h4 className="font-medium mb-2">{course.title}</h4>
                <p className="text-sm text-muted-foreground mb-2">{course.description}</p>
                <p className="text-sm text-muted-foreground">Status: {course.status}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
