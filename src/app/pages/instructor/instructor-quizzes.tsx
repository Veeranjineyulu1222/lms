import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { apiClient } from "../../lib/api-client";

type Course = { id: string; title: string };
type Quiz = {
  id: string;
  title: string;
  courseId: string;
  timeLimitMinutes: number;
  passingScore: number;
  isPublished: boolean;
};

export function InstructorQuizzes() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [title, setTitle] = useState("");
  const [courseId, setCourseId] = useState("");
  const [timeLimitMinutes, setTimeLimitMinutes] = useState("15");
  const [passingScore, setPassingScore] = useState("70");

  const coursesById = useMemo(() => Object.fromEntries(courses.map((c) => [c.id, c.title])), [courses]);

  const fetchData = async () => {
    try {
      const myCourses = await apiClient.get("/users/instructor/my-courses");
      const parsedCourses = Array.isArray(myCourses) ? myCourses : [];
      setCourses(parsedCourses);
      if (!courseId && parsedCourses.length) {
        setCourseId(parsedCourses[0].id);
      }

      const quizLists = await Promise.all(
        parsedCourses.map((course: Course) => apiClient.get(`/quizzes/course/${course.id}`)),
      );
      const merged = quizLists.flatMap((list) => (Array.isArray(list) ? list : []));
      setQuizzes(merged);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load quizzes");
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateQuiz = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      await apiClient.post("/quizzes", {
        title,
        courseId,
        timeLimitMinutes: Number(timeLimitMinutes),
        passingScore: Number(passingScore),
      });
      setTitle("");
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create quiz");
    } finally {
      setLoading(false);
    }
  };

  const handlePublishQuiz = async (quizId: string) => {
    setLoading(true);
    setError("");
    try {
      await apiClient.post(`/quizzes/${quizId}/publish`);
      await fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to publish quiz");
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout role="instructor">
      <div className="p-8 space-y-8">
        <div>
          <h1 className="text-3xl mb-2">Quiz Management</h1>
          <p className="text-muted-foreground">Create quizzes for your courses and publish to students</p>
        </div>

        <div className="bg-card rounded-xl p-6 border border-border shadow-sm">
          <h3 className="text-lg mb-6">Create New Quiz</h3>
          <form className="space-y-6" onSubmit={handleCreateQuiz}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm">Quiz Title</label>
                <Input
                  placeholder="Enter quiz title"
                  className="h-11"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm">Course</label>
                <select
                  className="w-full h-11 px-4 rounded-lg border border-border bg-input-background"
                  value={courseId}
                  onChange={(event) => setCourseId(event.target.value)}
                  required
                >
                  <option value="" disabled>Select course</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>{course.title}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm">Duration (minutes)</label>
                <Input
                  type="number"
                  className="h-11"
                  min={1}
                  value={timeLimitMinutes}
                  onChange={(event) => setTimeLimitMinutes(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm">Passing Score (%)</label>
                <Input
                  type="number"
                  className="h-11"
                  min={0}
                  max={100}
                  value={passingScore}
                  onChange={(event) => setPassingScore(event.target.value)}
                />
              </div>
            </div>

            <Button type="submit" disabled={loading || !courses.length}>
              {loading ? "Saving..." : "Create Quiz"}
            </Button>

            {error && <p className="text-sm text-destructive">{error}</p>}
          </form>
        </div>

        <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
          <table className="w-full">
            <thead className="bg-muted/50 border-b border-border">
              <tr>
                <th className="text-left px-6 py-4 text-sm font-medium">Quiz</th>
                <th className="text-left px-6 py-4 text-sm font-medium">Course</th>
                <th className="text-left px-6 py-4 text-sm font-medium">Duration</th>
                <th className="text-left px-6 py-4 text-sm font-medium">Pass Score</th>
                <th className="text-left px-6 py-4 text-sm font-medium">Status</th>
                <th className="text-left px-6 py-4 text-sm font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {quizzes.map((quiz) => (
                <tr key={quiz.id}>
                  <td className="px-6 py-4">{quiz.title}</td>
                  <td className="px-6 py-4 text-sm text-muted-foreground">{coursesById[quiz.courseId] ?? quiz.courseId}</td>
                  <td className="px-6 py-4 text-sm">{quiz.timeLimitMinutes} min</td>
                  <td className="px-6 py-4 text-sm">{quiz.passingScore}%</td>
                  <td className="px-6 py-4 text-sm">{quiz.isPublished ? "Published" : "Draft"}</td>
                  <td className="px-6 py-4">
                    {!quiz.isPublished && (
                      <Button size="sm" disabled={loading} onClick={() => handlePublishQuiz(quiz.id)}>
                        Publish
                      </Button>
                    )}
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
