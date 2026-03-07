import { useEffect, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { apiClient } from "../../lib/api-client";

type CourseMetric = {
  id: string;
  title: string;
  enrollments: number;
};

export function InstructorAnalytics() {
  const [metrics, setMetrics] = useState<CourseMetric[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const courses = await apiClient.get("/users/instructor/my-courses");
        const list = Array.isArray(courses) ? courses : [];

        const result: CourseMetric[] = [];
        for (const course of list) {
          const enrollments = await apiClient.get(`/courses/${course.id}/enrollments`);
          result.push({
            id: course.id,
            title: course.title,
            enrollments: Array.isArray(enrollments) ? enrollments.length : 0,
          });
        }

        setMetrics(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load analytics");
      }
    };

    load();
  }, []);

  return (
    <DashboardLayout role="instructor">
      <div className="p-8 space-y-6">
        <h1 className="text-3xl">Instructor Analytics</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <table className="w-full">
            <thead className="bg-muted/50">
              <tr>
                <th className="text-left p-3">Course</th>
                <th className="text-left p-3">Enrollments</th>
              </tr>
            </thead>
            <tbody>
              {metrics.map((item) => (
                <tr key={item.id} className="border-t border-border">
                  <td className="p-3">{item.title}</td>
                  <td className="p-3">{item.enrollments}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
