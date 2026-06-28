import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { apiClient } from "../../lib/api-client";

type Course = {
  id: string;
  title: string;
  progressPercent?: number;
};

export function StudentProgress() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const data = await apiClient.get("/users/student/my-courses");
        setCourses(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load progress");
      }
    };

    load();
  }, []);

  const average = useMemo(() => {
    if (!courses.length) return 0;
    const total = courses.reduce((sum, c) => sum + (c.progressPercent ?? 0), 0);
    return Math.round(total / courses.length);
  }, [courses]);

  return (
    <DashboardLayout role="student">
      <div className="p-8 space-y-6">
        <h1 className="text-3xl">My Progress</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="bg-card border border-border rounded-lg p-4">
          <p className="text-sm text-muted-foreground">Average Progress</p>
          <p className="text-2xl">{average}%</p>
        </div>
        <div className="space-y-3">
          {courses.map((course) => (
            <div key={course.id} className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center justify-between">
                <p className="font-medium">{course.title}</p>
                <p className="text-sm">{course.progressPercent ?? 0}%</p>
              </div>
              <div className="mt-2 h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full" style={{ width: `${course.progressPercent ?? 0}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
