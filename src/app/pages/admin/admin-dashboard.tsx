import { useEffect, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { apiClient } from "../../lib/api-client";

type Summary = {
  users: number;
  instructors: number;
  courses: number;
};

export function AdminDashboard() {
  const [summary, setSummary] = useState<Summary>({ users: 0, instructors: 0, courses: 0 });
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const [users, instructors, courses] = await Promise.all([
          apiClient.get("/users"),
          apiClient.get("/users/instructors"),
          apiClient.get("/courses"),
        ]);

        setSummary({
          users: Array.isArray(users) ? users.length : 0,
          instructors: Array.isArray(instructors) ? instructors.length : 0,
          courses: Array.isArray(courses) ? courses.length : 0,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load dashboard");
      }
    };

    load();
  }, []);

  return (
    <DashboardLayout role="admin">
      <div className="p-8 space-y-6">
        <h1 className="text-3xl">Admin Dashboard</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-card border border-border rounded-lg p-4">
            <p className="text-sm text-muted-foreground">Total Users</p>
            <p className="text-2xl">{summary.users}</p>
          </div>
          <div className="bg-card border border-border rounded-lg p-4">
            <p className="text-sm text-muted-foreground">Instructors</p>
            <p className="text-2xl">{summary.instructors}</p>
          </div>
          <div className="bg-card border border-border rounded-lg p-4">
            <p className="text-sm text-muted-foreground">Courses</p>
            <p className="text-2xl">{summary.courses}</p>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
