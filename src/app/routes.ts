import { createBrowserRouter } from "react-router";
import { LoginPage } from "./pages/login-page";
import { SignupPage } from "./pages/signup-page";
import { AdminDashboard } from "./pages/admin/admin-dashboard";
import { AdminCourses } from "./pages/admin/admin-courses";
import { AdminInstructors } from "./pages/admin/admin-instructors";
import { AdminNotifications } from "./pages/admin/admin-notifications";
import { InstructorDashboard } from "./pages/instructor/instructor-dashboard";
import { InstructorCourses } from "./pages/instructor/instructor-courses";
import { InstructorStudents } from "./pages/instructor/instructor-students";
import { InstructorQuizzes } from "./pages/instructor/instructor-quizzes";
import { InstructorLiveClasses } from "./pages/instructor/instructor-live-classes";
import { InstructorForum } from "./pages/instructor/instructor-forum";
import { InstructorAnalytics } from "./pages/instructor/instructor-analytics";
import { InstructorReview } from "./pages/instructor/instructor-review";
import { InstructorRejected } from "./pages/instructor/instructor-rejected";
import { StudentDashboard } from "./pages/student/student-dashboard";
import { StudentCourses } from "./pages/student/student-courses";
import { StudentCourseDetail } from "./pages/student/student-course-detail";
import { StudentVideoPlayer } from "./pages/student/student-video-player";
import { StudentQuiz } from "./pages/student/student-quiz";
import { StudentForum } from "./pages/student/student-forum";
import { StudentProgress } from "./pages/student/student-progress";
import { Marketplace } from "./pages/marketplace";
import { NotFound } from "./pages/not-found";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: LoginPage,
  },
  {
    path: "/login",
    Component: LoginPage,
  },
  {
    path: "/signup",
    Component: SignupPage,
  },
  {
    path: "/admin",
    Component: AdminDashboard,
  },
  {
    path: "/admin/courses",
    Component: AdminCourses,
  },
  {
    path: "/admin/instructors",
    Component: AdminInstructors,
  },
  {
    path: "/admin/notifications",
    Component: AdminNotifications,
  },
  {
    path: "/instructor",
    Component: InstructorDashboard,
  },
  {
    path: "/instructor/review",
    Component: InstructorReview,
  },
  {
    path: "/instructor/rejected",
    Component: InstructorRejected,
  },
  {
    path: "/instructor/courses",
    Component: InstructorCourses,
  },
  {
    path: "/instructor/students",
    Component: InstructorStudents,
  },
  {
    path: "/instructor/quizzes",
    Component: InstructorQuizzes,
  },
  {
    path: "/instructor/live-classes",
    Component: InstructorLiveClasses,
  },
  {
    path: "/instructor/forum",
    Component: InstructorForum,
  },
  {
    path: "/instructor/analytics",
    Component: InstructorAnalytics,
  },
  {
    path: "/student",
    Component: StudentDashboard,
  },
  {
    path: "/student/courses",
    Component: StudentCourses,
  },
  {
    path: "/student/courses/:id",
    Component: StudentCourseDetail,
  },
  {
    path: "/student/courses/:id/learn",
    Component: StudentVideoPlayer,
  },
  {
    path: "/student/quiz/:id",
    Component: StudentQuiz,
  },
  {
    path: "/student/forum",
    Component: StudentForum,
  },
  {
    path: "/student/progress",
    Component: StudentProgress,
  },
  {
    path: "/marketplace",
    Component: Marketplace,
  },
  {
    path: "*",
    Component: NotFound,
  },
]);
