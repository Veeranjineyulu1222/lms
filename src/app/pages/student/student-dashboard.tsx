import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { apiClient } from "../../lib/api-client";

type Course = { id: string; title: string; progressPercent?: number };

export function StudentDashboard() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const data = await apiClient.get("/users/student/my-courses");
        setCourses(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load dashboard");
      }
    };

    load();
  }, []);

  const completed = useMemo(() => courses.filter((c) => (c.progressPercent ?? 0) >= 100).length, [courses]);

  return (
    <DashboardLayout role="student">
      <div className="p-8 space-y-6">
        <h1 className="text-3xl">Student Dashboard</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-card border border-border rounded-lg p-4"><p className="text-sm text-muted-foreground">Enrolled</p><p className="text-2xl">{courses.length}</p></div>
          <div className="bg-card border border-border rounded-lg p-4"><p className="text-sm text-muted-foreground">Completed</p><p className="text-2xl">{completed}</p></div>
          <div className="bg-card border border-border rounded-lg p-4"><p className="text-sm text-muted-foreground">In Progress</p><p className="text-2xl">{courses.length - completed}</p></div>
        </div>
        <div className="space-y-2">
          {courses.slice(0, 5).map((course) => (
            <div key={course.id} className="bg-card border border-border rounded-lg p-4 flex items-center justify-between">
              <div>
                <p className="font-medium">{course.title}</p>
                <p className="text-sm text-muted-foreground">Progress: {course.progressPercent ?? 0}%</p>
              </div>
              <Link to={`/student/courses/${course.id}/learn`}><Button>Continue</Button></Link>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
