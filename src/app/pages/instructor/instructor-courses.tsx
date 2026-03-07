import { useEffect, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { apiClient } from "../../lib/api-client";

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
      await fetchCourses();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create course");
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
      setSuccess("Video uploaded successfully");
      if (videoCourseId) {
        const refreshed = await apiClient.get(`/videos/course/${videoCourseId}`);
        setVideos(Array.isArray(refreshed) ? refreshed : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload video");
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
      const refreshed = await apiClient.get(`/videos/course/${videoCourseId}`);
      setVideos(Array.isArray(refreshed) ? refreshed : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update video");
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
      const refreshed = await apiClient.get(`/videos/course/${videoCourseId}`);
      setVideos(Array.isArray(refreshed) ? refreshed : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete video");
    } finally {
      setLoading(false);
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
                <div className="flex gap-2">
                  <Button type="button" variant="outline" disabled={loading} onClick={() => handleUpdateVideo(video.id)}>
                    Update
                  </Button>
                  <Button type="button" variant="destructive" disabled={loading} onClick={() => handleDeleteVideo(video.id)}>
                    Delete
                  </Button>
                </div>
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
