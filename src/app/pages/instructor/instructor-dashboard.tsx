import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "../../components/dashboard-layout";
import { apiClient } from "../../lib/api-client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  Cell,
  XAxis,
  YAxis,
  Area,
  AreaChart,
} from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "../../components/ui/chart";
import { Badge } from "../../components/ui/badge";

type Summary = {
  myCourses: number;
  myStudents: number;
  myQuizzes: number;
  publishedCourses: number;
};

type Course = {
  id: string;
  title: string;
  status?: "draft" | "published";
  category?: string;
};

type Enrollment = {
  id: string;
  studentId: string;
  courseId: string;
  enrolledAt?: string;
};

type CourseMetric = {
  courseId: string;
  title: string;
  enrollments: number;
  status: "draft" | "published";
};

type MonthlyEnrollmentMetric = {
  month: string;
  enrollments: number;
};

const COLORS = [
  "#2563eb",
  "#0ea5e9",
  "#f59e0b",
  "#14b8a6",
  "#ef4444",
  "#8b5cf6",
  "#22c55e",
  "#f97316",
];

const formatMonth = (value: string) =>
  new Date(value).toLocaleDateString("en-US", { month: "short", year: "2-digit" });

export function InstructorDashboard() {
  const [summary, setSummary] = useState<Summary>({
    myCourses: 0,
    myStudents: 0,
    myQuizzes: 0,
    publishedCourses: 0,
  });
  const [courseMetrics, setCourseMetrics] = useState<CourseMetric[]>([]);
  const [monthlyEnrollmentMetrics, setMonthlyEnrollmentMetrics] = useState<MonthlyEnrollmentMetric[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const myCourses = await apiClient.get("/users/instructor/my-courses");
        const courses: Course[] = Array.isArray(myCourses) ? myCourses : [];
        const students = await apiClient.get("/users/instructor/my-students");

        const enrollmentLists = await Promise.all(
          courses.map((course) => apiClient.get(`/courses/${course.id}/enrollments`)),
        );

        const enrollmentsByCourse = enrollmentLists.map((list) =>
          (Array.isArray(list) ? list : []) as Enrollment[],
        );

        const nextCourseMetrics: CourseMetric[] = courses.map((course, index) => ({
          courseId: course.id,
          title: course.title,
          enrollments: enrollmentsByCourse[index].length,
          status: course.status ?? "draft",
        }));

        const monthBucket = new Map<string, number>();
        for (const list of enrollmentsByCourse) {
          for (const enrollment of list) {
            if (!enrollment.enrolledAt) continue;
            const monthKey = new Date(enrollment.enrolledAt).toISOString().slice(0, 7);
            monthBucket.set(monthKey, (monthBucket.get(monthKey) ?? 0) + 1);
          }
        }

        const nextMonthlyMetrics = [...monthBucket.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([month, enrollments]) => ({ month: formatMonth(`${month}-01`), enrollments }));

        const quizLists = await Promise.all(
          courses.map((course: { id: string }) => apiClient.get(`/quizzes/course/${course.id}`)),
        );
        const quizzesCount = quizLists.reduce(
          (acc, list) => acc + (Array.isArray(list) ? list.length : 0),
          0,
        );

        setSummary({
          myCourses: courses.length,
          myStudents: Array.isArray(students) ? students.length : 0,
          myQuizzes: quizzesCount,
          publishedCourses: courses.filter((course) => course.status === "published").length,
        });
        setCourseMetrics(nextCourseMetrics);
        setMonthlyEnrollmentMetrics(nextMonthlyMetrics);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load dashboard");
      }
    };

    load();
  }, []);

  const topCourses = useMemo(
    () => [...courseMetrics].sort((a, b) => b.enrollments - a.enrollments).slice(0, 8),
    [courseMetrics],
  );

  const totalEnrollments = useMemo(
    () => courseMetrics.reduce((acc, course) => acc + course.enrollments, 0),
    [courseMetrics],
  );

  return (
    <DashboardLayout role="instructor">
      <div className="p-8 space-y-6">
        <div className="space-y-1">
          <h1 className="text-3xl">Instructor Intelligence Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Premium analytics view with course-wise student segmentation and trend insights.
          </p>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-card border border-border rounded-lg p-4">
            <p className="text-sm text-muted-foreground">My Courses</p>
            <p className="text-2xl">{summary.myCourses}</p>
          </div>
          <div className="bg-card border border-border rounded-lg p-4">
            <p className="text-sm text-muted-foreground">Published Courses</p>
            <p className="text-2xl">{summary.publishedCourses}</p>
          </div>
          <div className="bg-card border border-border rounded-lg p-4">
            <p className="text-sm text-muted-foreground">My Students</p>
            <p className="text-2xl">{summary.myStudents}</p>
          </div>
          <div className="bg-card border border-border rounded-lg p-4">
            <p className="text-sm text-muted-foreground">My Quizzes</p>
            <p className="text-2xl">{summary.myQuizzes}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="bg-card border border-border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg">Enrollment Share by Course</h2>
              <Badge variant="outline">Pie View</Badge>
            </div>
            <ChartContainer
              className="h-[320px]"
              config={{
                enrollments: {
                  label: "Enrollments",
                  color: "hsl(var(--chart-1))",
                },
              }}
            >
              <PieChart>
                <ChartTooltip content={<ChartTooltipContent nameKey="title" />} />
                <Pie
                  data={courseMetrics}
                  dataKey="enrollments"
                  nameKey="title"
                  innerRadius={58}
                  outerRadius={102}
                  strokeWidth={2}
                >
                  {courseMetrics.map((entry, index) => (
                    <Cell key={entry.courseId} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <ChartLegend content={<ChartLegendContent nameKey="title" />} />
              </PieChart>
            </ChartContainer>
          </div>

          <div className="bg-card border border-border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg">Top Courses by Enrollment</h2>
              <Badge variant="outline">Bar View</Badge>
            </div>
            <ChartContainer
              className="h-[320px]"
              config={{
                enrollments: {
                  label: "Enrollments",
                  color: "hsl(var(--chart-2))",
                },
              }}
            >
              <BarChart data={topCourses} margin={{ left: 8, right: 12, top: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="title" tickLine={false} axisLine={false} interval={0} angle={-25} height={72} textAnchor="end" />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="enrollments" radius={[8, 8, 0, 0]} fill="var(--color-enrollments)" />
              </BarChart>
            </ChartContainer>
          </div>
        </div>

        <div className="bg-card border border-border rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg">Enrollment Trend</h2>
            <Badge variant="outline">Area View</Badge>
          </div>
          <ChartContainer
            className="h-[300px]"
            config={{
              enrollments: {
                label: "Enrollments",
                color: "hsl(var(--chart-3))",
              },
            }}
          >
            <AreaChart data={monthlyEnrollmentMetrics} margin={{ left: 8, right: 12, top: 8 }}>
              <defs>
                <linearGradient id="enrollmentsGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-enrollments)" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="var(--color-enrollments)" stopOpacity={0.08} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Area
                type="monotone"
                dataKey="enrollments"
                stroke="var(--color-enrollments)"
                fill="url(#enrollmentsGradient)"
                strokeWidth={2}
              />
            </AreaChart>
          </ChartContainer>
        </div>

        <div className="bg-card border border-border rounded-lg p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg">Students Segregated by Course</h2>
            <Badge variant="secondary">Total Enrollments: {totalEnrollments}</Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {courseMetrics.map((course) => (
              <div
                key={course.courseId}
                className="rounded-lg border border-border p-4 bg-gradient-to-br from-card via-card to-muted/30"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium line-clamp-2">{course.title}</p>
                  <Badge variant={course.status === "published" ? "default" : "outline"}>
                    {course.status}
                  </Badge>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">Enrolled Students</p>
                <p className="text-2xl">{course.enrollments}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
