import { UserRole } from "./auth-service";

export const getRoleHomeRoute = (role: UserRole) => {
  if (role === "admin") return "/admin";
  if (role === "instructor") return "/instructor";
  return "/student";
};
