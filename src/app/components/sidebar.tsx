import { Link, useLocation, useNavigate } from "react-router";
import { 
  LayoutDashboard, 
  BookOpen, 
  Users, 
  Bell,
  LogOut,
  GraduationCap,
  MessageSquare,
  Video,
  ClipboardList,
  BarChart3
} from "lucide-react";
import { cn } from "../lib/utils";
import { authService } from "../lib/auth-service";

interface SidebarProps {
  role: "admin" | "instructor" | "student";
}

export function Sidebar({ role }: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await authService.logout();
    navigate("/login");
  };

  const getMenuItems = () => {
    switch (role) {
      case "admin":
        return [
          { icon: LayoutDashboard, label: "Dashboard", path: "/admin" },
          { icon: BookOpen, label: "Courses", path: "/admin/courses" },
          { icon: Users, label: "Instructors", path: "/admin/instructors" },
          { icon: Bell, label: "Notifications", path: "/admin/notifications" },
        ];
      case "instructor":
        return [
          { icon: LayoutDashboard, label: "Dashboard", path: "/instructor" },
          { icon: BookOpen, label: "Courses", path: "/instructor/courses" },
          { icon: Users, label: "Students", path: "/instructor/students" },
          { icon: ClipboardList, label: "Quizzes", path: "/instructor/quizzes" },
          { icon: Video, label: "Live Classes", path: "/instructor/live-classes" },
          { icon: MessageSquare, label: "Forum", path: "/instructor/forum" },
          { icon: BarChart3, label: "Analytics", path: "/instructor/analytics" },
        ];
      case "student":
        return [
          { icon: LayoutDashboard, label: "Dashboard", path: "/student" },
          { icon: BookOpen, label: "My Courses", path: "/student/courses" },
          { icon: GraduationCap, label: "Marketplace", path: "/marketplace" },
          { icon: MessageSquare, label: "Forum", path: "/student/forum" },
          { icon: BarChart3, label: "Progress", path: "/student/progress" },
        ];
    }
  };

  const menuItems = getMenuItems();

  return (
    <div className="w-64 bg-sidebar border-r border-sidebar-border h-screen flex flex-col">
      <div className="p-6">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
            <GraduationCap className="w-5 h-5 text-primary-foreground" />
          </div>
          <span className="text-xl font-semibold">LearnHub</span>
        </div>
      </div>

      <nav className="flex-1 px-4 space-y-1">
        {menuItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "flex items-center gap-3 px-4 py-3 rounded-lg transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-sidebar-foreground hover:bg-sidebar-accent"
              )}
            >
              <item.icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-sidebar-border">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-4 py-3 rounded-lg w-full text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
        >
          <LogOut className="w-5 h-5" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );
}
