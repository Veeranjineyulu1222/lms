import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import { apiClient } from "../../lib/api-client";

type Instructor = {
  id: string;
  uid: string;
  displayName: string;
  email: string;
};

type Course = {
  id: string;
  title: string;
  instructorId?: string;
};

export function AdminInstructors() {
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedInstructorId, setSelectedInstructorId] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const instructorById = useMemo(
    () => Object.fromEntries(instructors.map((instructor) => [instructor.uid, instructor.displayName])),
    [instructors],
  );

  const fetchData = async () => {
    try {
      const [instructorsData, coursesData] = await Promise.all([
        apiClient.get("/users/instructors"),
        apiClient.get("/courses"),
      ]);

      setInstructors(Array.isArray(instructorsData) ? instructorsData : []);
      setCourses(Array.isArray(coursesData) ? coursesData : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin data");
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAssign = async () => {
    if (!selectedInstructorId || !selectedCourseId) return;

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await apiClient.post(`/courses/${selectedCourseId}/assign-instructor`, {
        instructorId: selectedInstructorId,
      });
      setSuccess("Instructor assigned successfully");
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to assign instructor");
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout role="admin">
      <div className="p-8 space-y-8">
        <div>
          <h1 className="text-3xl mb-2">Instructor Management</h1>
          <p className="text-muted-foreground">Assign instructors to courses</p>
        </div>

        <div className="bg-card rounded-xl p-6 border border-border shadow-sm space-y-4">
          <h3 className="text-lg">Assign Course to Instructor</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <select
              className="h-11 px-4 rounded-lg border border-border bg-input-background"
              value={selectedInstructorId}
              onChange={(event) => setSelectedInstructorId(event.target.value)}
            >
              <option value="">Select Instructor</option>
              {instructors.map((instructor) => (
                <option key={instructor.id} value={instructor.uid}>
                  {instructor.displayName} ({instructor.email})
                </option>
              ))}
            </select>

            <select
              className="h-11 px-4 rounded-lg border border-border bg-input-background"
              value={selectedCourseId}
              onChange={(event) => setSelectedCourseId(event.target.value)}
            >
              <option value="">Select Course</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>

            <Button className="h-11" disabled={loading} onClick={handleAssign}>
              {loading ? "Assigning..." : "Assign Course"}
            </Button>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          {success && <p className="text-sm text-green-600">{success}</p>}
        </div>

        <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
          <table className="w-full">
            <thead className="bg-muted/50 border-b border-border">
              <tr>
                <th className="text-left px-6 py-4 text-sm font-medium">Course</th>
                <th className="text-left px-6 py-4 text-sm font-medium">Assigned Instructor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {courses.map((course) => (
                <tr key={course.id}>
                  <td className="px-6 py-4">{course.title}</td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">
                    {course.instructorId ? instructorById[course.instructorId] ?? course.instructorId : "Unassigned"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
