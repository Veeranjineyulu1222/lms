import { useEffect, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { apiClient } from "../../lib/api-client";

type Course = { id: string; title: string };
type LiveClass = { id: string; title: string; courseId: string; scheduledAt: string; meetingLink: string; provider: string };

export function InstructorLiveClasses() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<LiveClass[]>([]);
  const [courseId, setCourseId] = useState("");
  const [title, setTitle] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [meetingLink, setMeetingLink] = useState("");
  const [provider, setProvider] = useState("google_meet");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    try {
      const [myCourses, sessions] = await Promise.all([
        apiClient.get("/users/instructor/my-courses"),
        apiClient.get("/live-classes"),
      ]);
      const c = Array.isArray(myCourses) ? myCourses : [];
      setCourses(c);
      setClasses(Array.isArray(sessions) ? sessions : []);
      if (!courseId && c.length) setCourseId(c[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load live classes");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      setLoading(true);
      setError("");
      await apiClient.post("/live-classes", { courseId, title, scheduledAt, meetingLink, provider });
      setTitle("");
      setScheduledAt("");
      setMeetingLink("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create live class");
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout role="instructor">
      <div className="p-8 space-y-6">
        <h1 className="text-3xl">Live Classes</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <form className="bg-card border border-border rounded-lg p-4 space-y-3" onSubmit={create}>
          <select className="w-full h-10 px-3 rounded-lg border border-border bg-input-background" value={courseId} onChange={(e) => setCourseId(e.target.value)} required>
            <option value="">Select course</option>
            {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select>
          <Input placeholder="Class title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <Input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} required />
          <Input placeholder="Meeting link" value={meetingLink} onChange={(e) => setMeetingLink(e.target.value)} required />
          <select className="w-full h-10 px-3 rounded-lg border border-border bg-input-background" value={provider} onChange={(e) => setProvider(e.target.value)}>
            <option value="google_meet">Google Meet</option>
            <option value="zoom">Zoom</option>
          </select>
          <Button type="submit" disabled={loading}>{loading ? "Saving..." : "Schedule"}</Button>
        </form>
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <table className="w-full">
            <thead className="bg-muted/50"><tr><th className="text-left p-3">Title</th><th className="text-left p-3">When</th><th className="text-left p-3">Link</th></tr></thead>
            <tbody>
              {classes.map((item) => (
                <tr key={item.id} className="border-t border-border">
                  <td className="p-3">{item.title}</td>
                  <td className="p-3">{item.scheduledAt}</td>
                  <td className="p-3"><a className="text-primary underline" href={item.meetingLink} target="_blank" rel="noreferrer">Open</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
