import { useEffect, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { apiClient } from "../../lib/api-client";

type Post = { id: string; title: string; content: string; courseId: string; createdAt?: string };
type Course = { id: string; title: string };

export function InstructorForum() {
  const [courseId, setCourseId] = useState("");
  const [courses, setCourses] = useState<Course[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState("");

  const load = async (selectedCourseId?: string) => {
    try {
      const myCourses = await apiClient.get("/users/instructor/my-courses");
      const list = Array.isArray(myCourses) ? myCourses : [];
      setCourses(list);

      const currentCourseId = selectedCourseId ?? courseId ?? list[0]?.id ?? "";
      if (currentCourseId) {
        setCourseId(currentCourseId);
        const data = await apiClient.get(`/forum/posts?courseId=${currentCourseId}`);
        setPosts(Array.isArray(data) ? data : []);
      } else {
        setPosts([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load forum");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createPost = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      setError("");
      await apiClient.post("/forum/posts", { courseId, title, content });
      setTitle("");
      setContent("");
      await load(courseId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create post");
    }
  };

  return (
    <DashboardLayout role="instructor">
      <div className="p-8 space-y-6">
        <h1 className="text-3xl">Instructor Forum</h1>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="bg-card border border-border rounded-lg p-4 space-y-3">
          <select className="w-full h-10 px-3 rounded-lg border border-border bg-input-background" value={courseId} onChange={(e) => load(e.target.value)}>
            {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select>
          <form className="space-y-3" onSubmit={createPost}>
            <Input placeholder="Post title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            <textarea className="w-full h-24 px-3 py-2 rounded-lg border border-border bg-input-background" value={content} onChange={(e) => setContent(e.target.value)} required />
            <Button type="submit">Create Post</Button>
          </form>
        </div>
        <div className="space-y-3">
          {posts.map((post) => (
            <div key={post.id} className="bg-card border border-border rounded-lg p-4">
              <h3 className="font-medium">{post.title}</h3>
              <p className="text-sm text-muted-foreground mt-1">{post.content}</p>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
