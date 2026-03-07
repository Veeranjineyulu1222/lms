import { useEffect, useState } from "react";
import { DashboardLayout } from "../components/dashboard-layout";
import { Button } from "../components/ui/button";
import { apiClient } from "../lib/api-client";

type Course = {
  id: string;
  title: string;
  description: string;
  category?: string;
  price?: number;
  isFree?: boolean;
  status?: string;
};

export function Marketplace() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loadingId, setLoadingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = async () => {
    try {
      const data = await apiClient.get("/courses");
      const list = Array.isArray(data) ? data : [];
      setCourses(list.filter((course) => course.status === "published"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load courses");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const enroll = async (courseId: string) => {
    try {
      setLoadingId(courseId);
      setError("");
      setSuccess("");
      await apiClient.post(`/courses/${courseId}/enrollments`);
      setSuccess("Enrollment successful");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enrollment failed");
    } finally {
      setLoadingId("");
    }
  };

  return (
    <DashboardLayout role="student">
      <div className="p-8 space-y-6">
        <h1 className="text-3xl">Marketplace</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {success && <p className="text-sm text-green-600">{success}</p>}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {courses.map((course) => (
            <div key={course.id} className="bg-card border border-border rounded-lg p-4 space-y-2">
              <h3 className="font-medium">{course.title}</h3>
              <p className="text-sm text-muted-foreground line-clamp-3">{course.description}</p>
              <p className="text-sm text-muted-foreground">{course.category || "General"}</p>
              <p className="text-sm">{course.isFree ? "Free" : `$${course.price ?? 0}`}</p>
              <Button disabled={loadingId === course.id} onClick={() => enroll(course.id)}>
                {loadingId === course.id ? "Enrolling..." : "Enroll"}
              </Button>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
