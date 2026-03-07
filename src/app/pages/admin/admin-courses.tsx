import { useEffect, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { apiClient } from "../../lib/api-client";

type Course = {
  id: string;
  title: string;
  category?: string;
  status?: string;
  instructorId?: string;
  isFree?: boolean;
  price?: number;
};

export function AdminCourses() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const data = await apiClient.get("/courses");
        setCourses(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load courses");
      }
    };

    load();
  }, []);

  return (
    <DashboardLayout role="admin">
      <div className="p-8 space-y-6">
        <h1 className="text-3xl">Course Management</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <table className="w-full">
            <thead className="bg-muted/50">
              <tr>
                <th className="text-left p-3">Title</th>
                <th className="text-left p-3">Category</th>
                <th className="text-left p-3">Status</th>
                <th className="text-left p-3">Type</th>
                <th className="text-left p-3">Instructor</th>
              </tr>
            </thead>
            <tbody>
              {courses.map((course) => (
                <tr key={course.id} className="border-t border-border">
                  <td className="p-3">{course.title}</td>
                  <td className="p-3">{course.category || "-"}</td>
                  <td className="p-3">{course.status || "draft"}</td>
                  <td className="p-3">{course.isFree ? "Free" : `$${course.price ?? 0}`}</td>
                  <td className="p-3">{course.instructorId || "Unassigned"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
