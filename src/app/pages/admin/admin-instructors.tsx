import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../components/ui/alert-dialog";
import { apiClient } from "../../lib/api-client";

type Instructor = {
  id: string;
  uid: string;
  displayName: string;
  email: string;
  status?: string;
};

type Course = {
  id: string;
  title: string;
  instructorId?: string;
};

export function AdminInstructors() {
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [instructorDrafts, setInstructorDrafts] = useState<Record<string, { displayName: string; email: string; status: string }>>({});
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedInstructorId, setSelectedInstructorId] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{ uid: string; name: string } | null>(null);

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
      const mapped = Object.fromEntries(
        (Array.isArray(instructorsData) ? instructorsData : []).map((instructor) => [
          instructor.uid,
          {
            displayName: instructor.displayName || "",
            email: instructor.email || "",
            status: instructor.status || "pending",
          },
        ]),
      );
      setInstructorDrafts(mapped);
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

  const handleApproveInstructor = async (instructorId: string) => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await apiClient.patch(`/users/instructors/${instructorId}/approve`);
      setSuccess("Instructor request approved successfully");
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to approve instructor request");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateInstructor = async (instructorId: string) => {
    const draft = instructorDrafts[instructorId];
    if (!draft) return;

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await apiClient.patch(`/users/instructors/${instructorId}`, {
        displayName: draft.displayName,
        email: draft.email,
        status: draft.status,
      });
      setSuccess("Instructor updated successfully");
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update instructor");
    } finally {
      setLoading(false);
    }
  };

  const handleRejectInstructor = async (instructorId: string) => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await apiClient.patch(`/users/instructors/${instructorId}/reject`);
      setSuccess("Instructor request rejected successfully");
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reject instructor request");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteInstructor = async (instructorId: string) => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      await apiClient.delete(`/users/instructors/${instructorId}`);
      setSuccess("Instructor deleted successfully");
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete instructor");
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
          <div className="p-6 border-b border-border">
            <h3 className="text-lg mb-4">Instructor Requests</h3>
            <div className="space-y-3">
              {instructors.map((instructor) => (
                <div key={instructor.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 w-full">
                    <input
                      className="h-10 px-3 rounded-lg border border-border bg-input-background"
                      value={instructorDrafts[instructor.uid]?.displayName ?? ""}
                      onChange={(event) =>
                        setInstructorDrafts((prev) => ({
                          ...prev,
                          [instructor.uid]: {
                            ...(prev[instructor.uid] || { displayName: "", email: "", status: "pending" }),
                            displayName: event.target.value,
                          },
                        }))
                      }
                    />
                    <input
                      className="h-10 px-3 rounded-lg border border-border bg-input-background"
                      value={instructorDrafts[instructor.uid]?.email ?? ""}
                      onChange={(event) =>
                        setInstructorDrafts((prev) => ({
                          ...prev,
                          [instructor.uid]: {
                            ...(prev[instructor.uid] || { displayName: "", email: "", status: "pending" }),
                            email: event.target.value,
                          },
                        }))
                      }
                    />
                    <select
                      className="h-10 px-3 rounded-lg border border-border bg-input-background"
                      value={instructorDrafts[instructor.uid]?.status ?? "pending"}
                      onChange={(event) =>
                        setInstructorDrafts((prev) => ({
                          ...prev,
                          [instructor.uid]: {
                            ...(prev[instructor.uid] || { displayName: "", email: "", status: "pending" }),
                            status: event.target.value,
                          },
                        }))
                      }
                    >
                      <option value="pending">pending</option>
                      <option value="active">active</option>
                      <option value="rejected">rejected</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-2 w-full md:w-auto">
                    {instructor.status !== "active" && (
                      <Button
                        type="button"
                        disabled={loading}
                        onClick={() => handleApproveInstructor(instructor.uid)}
                      >
                        Approve Request
                      </Button>
                    )}
                    {instructor.status !== "rejected" && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={loading}
                        onClick={() => handleRejectInstructor(instructor.uid)}
                      >
                        Reject Request
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      disabled={loading}
                      onClick={() => handleUpdateInstructor(instructor.uid)}
                    >
                      Update
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={loading}
                      onClick={() =>
                        setDeleteTarget({
                          uid: instructor.uid,
                          name: instructor.displayName || instructor.email,
                        })
                      }
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
              {!instructors.length && (
                <p className="text-sm text-muted-foreground">No instructor requests found.</p>
              )}
            </div>
          </div>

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

        <AlertDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Instructor</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete {deleteTarget?.name || "this instructor"}? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => {
                  if (!deleteTarget) return;
                  void handleDeleteInstructor(deleteTarget.uid);
                  setDeleteTarget(null);
                }}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </DashboardLayout>
  );
}
