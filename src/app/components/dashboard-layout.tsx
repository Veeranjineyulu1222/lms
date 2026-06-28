import { ReactNode, useEffect, useState } from "react";
import { apiClient } from "../lib/api-client";
import { Sidebar } from "./sidebar";
import { StudentChatbotWidget } from "./student-chatbot-widget";
import { authService } from "../lib/auth-service";

interface DashboardLayoutProps {
  role: "admin" | "instructor" | "student";
  children: ReactNode;
}

export function DashboardLayout({ role, children }: DashboardLayoutProps) {
  const [reviewBlocked, setReviewBlocked] = useState(false);
  const [resolvedRole, setResolvedRole] = useState<"admin" | "instructor" | "student">(role);

  useEffect(() => {
    let active = true;

    const cached = authService.getCachedUser();
    if (cached?.role && active) {
      setResolvedRole(cached.role);
      setReviewBlocked(cached.role === "instructor" && cached.status !== "active");

      if (cached.role !== "instructor") {
        return () => {
          active = false;
        };
      }
    }

    const loadProfile = async () => {
      try {
        const me = (await apiClient.get("/auth/me")) as { role?: string; status?: string };
        if (!active) return;
        const nextRole = (me?.role || role) as "admin" | "instructor" | "student";
        setResolvedRole(nextRole);
        setReviewBlocked(nextRole === "instructor" && me?.status !== "active");
      } catch {
        if (!active) return;
        setResolvedRole(role);
        setReviewBlocked(false);
      }
    };

    void loadProfile();

    return () => {
      active = false;
    };
  }, [role]);

  if (resolvedRole === "instructor" && reviewBlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6">
        <div className="w-full max-w-xl rounded-xl border border-border bg-card p-8 text-center shadow-sm">
          <p className="text-lg">
            Your request is under review please wait till admin accepts your request
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar role={resolvedRole} />
      <main className="flex-1 overflow-auto">
        {children}
      </main>
      {resolvedRole === "student" && <StudentChatbotWidget />}
    </div>
  );
}
