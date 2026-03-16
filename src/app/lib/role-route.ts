import { UserRole } from "./auth-service";

export const getRoleHomeRoute = (role: UserRole, status?: string) => {
  if (role === "admin") return "/admin";
  if (role === "instructor") {
    return status === "active" ? "/instructor" : "/instructor/review";
  }
  return "/student";
};
