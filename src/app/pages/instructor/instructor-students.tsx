import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { apiClient } from "../../lib/api-client";

type Student = {
  id: string;
  uid: string;
  email: string;
  displayName: string;
};

type Course = { id: string; title: string };
type Enrollment = { id: string; studentId: string; courseId: string };

export function InstructorStudents() {
  const [students, setStudents] = useState<Student[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [courseSelection, setCourseSelection] = useState<Record<string, string>>({});
  const [editName, setEditName] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const courseById = useMemo(() => Object.fromEntries(courses.map((course) => [course.id, course.title])), [courses]);

  const fetchData = async () => {
    try {
      const [allStudents, myCourses] = await Promise.all([
        apiClient.get("/users/students"),
        apiClient.get("/users/instructor/my-courses"),
      ]);

      const parsedStudents = Array.isArray(allStudents) ? allStudents : [];
      const parsedCourses = Array.isArray(myCourses) ? myCourses : [];

      setStudents(parsedStudents);
      setCourses(parsedCourses);

      const enrollmentLists = await Promise.all(
        parsedCourses.map((course: Course) => apiClient.get(`/courses/${course.id}/enrollments`)),
      );
      const merged = enrollmentLists.flatMap((list) => (Array.isArray(list) ? list : []));
      setEnrollments(merged);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load students");
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateStudent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await apiClient.post("/users/students", {
        displayName: newName,
        email: newEmail,
        password: newPassword || undefined,
      });
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setSuccess("Student created successfully");
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create student");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStudent = async (studentId: string) => {
    const displayName = editName[studentId];
    if (!displayName) return;

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await apiClient.patch(`/users/students/${studentId}`, { displayName });
      setSuccess("Student updated successfully");
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update student");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStudent = async (studentId: string) => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await apiClient.delete(`/users/students/${studentId}`);
      setSuccess("Student deleted successfully");
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete student");
    } finally {
      setLoading(false);
    }
  };

  const handleEnroll = async (studentId: string) => {
    const selectedCourseId = courseSelection[studentId];
    if (!selectedCourseId) return;

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await apiClient.post(`/courses/${selectedCourseId}/enrollments`, { studentId });
      setSuccess("Student enrolled successfully");
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to enroll student");
    } finally {
      setLoading(false);
    }
  };

  const isEnrolledInSelected = (studentId: string) => {
    const selectedCourseId = courseSelection[studentId];
    if (!selectedCourseId) return false;
    return enrollments.some((enrollment) => enrollment.studentId === studentId && enrollment.courseId === selectedCourseId);
  };

  return (
    <DashboardLayout role="instructor">
      <div className="p-8 space-y-8">
        <div>
          <h1 className="text-3xl mb-2">Students</h1>
          <p className="text-muted-foreground">Instructor CRUD and enrollment management</p>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {success && <p className="text-sm text-green-600">{success}</p>}

        <div className="bg-card rounded-xl p-6 border border-border shadow-sm">
          <h3 className="text-lg mb-6">Create Student</h3>
          <form className="grid grid-cols-1 md:grid-cols-4 gap-4" onSubmit={handleCreateStudent}>
            <Input placeholder="Full name" value={newName} onChange={(e) => setNewName(e.target.value)} required />
            <Input type="email" placeholder="Email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
            <Input type="password" placeholder="Password (optional)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            <Button type="submit" disabled={loading}>{loading ? "Saving..." : "Create"}</Button>
          </form>
        </div>

        <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
          <table className="w-full">
            <thead className="bg-muted/50 border-b border-border">
              <tr>
                <th className="text-left px-6 py-4 text-sm font-medium">Student</th>
                <th className="text-left px-6 py-4 text-sm font-medium">Email</th>
                <th className="text-left px-6 py-4 text-sm font-medium">Enroll</th>
                <th className="text-left px-6 py-4 text-sm font-medium">CRUD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {students.map((student) => {
                const selectedCourseId = courseSelection[student.id] || "";
                const enrolled = isEnrolledInSelected(student.id);
                const enrolledCourses = enrollments
                  .filter((enrollment) => enrollment.studentId === student.id)
                  .map((enrollment) => courseById[enrollment.courseId] || enrollment.courseId)
                  .join(", ");

                return (
                  <tr key={student.id}>
                    <td className="px-6 py-4">
                      <div className="space-y-2">
                        <div>{student.displayName || "Student"}</div>
                        <Input
                          placeholder="Update name"
                          value={editName[student.id] ?? ""}
                          onChange={(event) => setEditName((prev) => ({ ...prev, [student.id]: event.target.value }))}
                        />
                        <div className="text-xs text-muted-foreground">Courses: {enrolledCourses || "-"}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-muted-foreground">{student.email}</td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <select
                          className="h-10 px-3 rounded-lg border border-border bg-input-background min-w-[180px]"
                          value={selectedCourseId}
                          onChange={(event) => setCourseSelection((prev) => ({ ...prev, [student.id]: event.target.value }))}
                        >
                          <option value="">Select course</option>
                          {courses.map((course) => (
                            <option key={course.id} value={course.id}>{course.title}</option>
                          ))}
                        </select>
                        <Button size="sm" disabled={loading || !selectedCourseId || enrolled} onClick={() => handleEnroll(student.id)}>
                          {enrolled ? "Enrolled" : "Enroll"}
                        </Button>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" disabled={loading || !editName[student.id]} onClick={() => handleUpdateStudent(student.id)}>
                          Update
                        </Button>
                        <Button size="sm" variant="destructive" disabled={loading} onClick={() => handleDeleteStudent(student.id)}>
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
