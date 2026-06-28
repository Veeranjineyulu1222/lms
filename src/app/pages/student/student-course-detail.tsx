import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import { apiClient } from "../../lib/api-client";

type Course = {
  id: string;
  title: string;
  description: string;
  category?: string;
  status?: string;
  progressPercent?: number;
};

type Video = {
  id: string;
  title: string;
  secureUrl: string;
  durationSec?: number;
};

export function StudentCourseDetail() {
  const { id } = useParams();
  const [course, setCourse] = useState<Course | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        if (!id) return;
        const [courseData, videoData] = await Promise.all([
          apiClient.get(`/courses/${id}`),
          apiClient.get(`/videos/course/${id}`),
        ]);
        setCourse(courseData ?? null);
        setVideos(Array.isArray(videoData) ? videoData : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load course");
      }
    };

    load();
  }, [id]);

  return (
    <DashboardLayout role="student">
      <div className="p-8 space-y-8">
        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="bg-card rounded-xl p-6 border border-border shadow-sm space-y-3">
          <h1 className="text-3xl">{course?.title ?? "Course"}</h1>
          <p className="text-muted-foreground">{course?.description ?? "No description"}</p>
          <p className="text-sm text-muted-foreground">Progress: {course?.progressPercent ?? 0}%</p>
          <Link to={`/student/courses/${id}/learn`}>
            <Button>Continue Learning</Button>
          </Link>
        </div>

        <div className="bg-card rounded-xl p-6 border border-border shadow-sm">
          <h3 className="text-lg mb-4">Course Videos</h3>
          <div className="space-y-3">
            {videos.map((video) => (
              <div key={video.id} className="border border-border rounded-lg p-4 flex items-center justify-between">
                <div>
                  <p className="font-medium">{video.title}</p>
                  <p className="text-sm text-muted-foreground">{video.durationSec ?? 0} sec</p>
                </div>
                <Link to={`/student/courses/${id}/learn?videoId=${video.id}`}>
                  <Button variant="outline">Watch</Button>
                </Link>
              </div>
            ))}
            {!videos.length && <p className="text-sm text-muted-foreground">No videos uploaded yet.</p>}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
