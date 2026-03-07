import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import { apiClient } from "../../lib/api-client";

type Course = {
  id: string;
  title: string;
  description: string;
  status: "draft" | "published";
  progressPercent?: number;
};

export function StudentCourses() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [error, setError] = useState("");

  const inProgress = useMemo(() => courses.filter((course) => (course.progressPercent ?? 0) < 100), [courses]);
  const completed = useMemo(() => courses.filter((course) => (course.progressPercent ?? 0) >= 100), [courses]);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await apiClient.get("/users/student/my-courses");
        setCourses(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load courses");
      }
    };

    load();
  }, []);

  return (
    <DashboardLayout role="student">
      <div className="p-8 space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl mb-2">My Courses</h1>
            <p className="text-muted-foreground">Your enrolled and published courses</p>
          </div>
          <Link to="/marketplace">
            <Button>Browse More Courses</Button>
          </Link>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="flex gap-2 border-b border-border">
          <button className="px-4 py-3 border-b-2 border-primary text-primary font-medium">All ({courses.length})</button>
          <button className="px-4 py-3 text-muted-foreground">In Progress ({inProgress.length})</button>
          <button className="px-4 py-3 text-muted-foreground">Completed ({completed.length})</button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {courses.map((course) => (
            <div key={course.id} className="bg-card rounded-xl border border-border shadow-sm p-6 space-y-3">
              <h3 className="font-medium">{course.title}</h3>
              <p className="text-sm text-muted-foreground line-clamp-3">{course.description}</p>
              <p className="text-sm text-muted-foreground">Progress: {course.progressPercent ?? 0}%</p>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full" style={{ width: `${course.progressPercent ?? 0}%` }} />
              </div>
              <div className="pt-2 flex gap-2">
                <Link to={`/student/courses/${course.id}/learn`} className="flex-1">
                  <Button className="w-full">Continue</Button>
                </Link>
                <Link to={`/student/courses/${course.id}`}>
                  <Button variant="outline">Details</Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
