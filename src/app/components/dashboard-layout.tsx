import { ReactNode, useEffect, useState } from "react";
import { apiClient } from "../lib/api-client";
import { Sidebar } from "./sidebar";

interface DashboardLayoutProps {
  role: "admin" | "instructor" | "student";
  children: ReactNode;
}

export function DashboardLayout({ role, children }: DashboardLayoutProps) {
  const [reviewBlocked, setReviewBlocked] = useState(false);

  useEffect(() => {
    if (role !== "instructor") {
      return;
    }

    let active = true;

    const loadProfile = async () => {
      try {
        const me = (await apiClient.get("/auth/me")) as { role?: string; status?: string };
        if (!active) return;
        setReviewBlocked(me?.role === "instructor" && me?.status !== "active");
      } catch {
        if (!active) return;
        setReviewBlocked(false);
      }
    };

    void loadProfile();

    return () => {
      active = false;
    };
  }, [role]);

  if (role === "instructor" && reviewBlocked) {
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
      <Sidebar role={role} />
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  );
}
