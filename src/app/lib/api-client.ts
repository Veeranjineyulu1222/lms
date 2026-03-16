import { firebaseAuth, waitForAuthReady, waitForCurrentUser } from "./firebase";

const trimTrailingSlash = (value: string) => value.replace(/\/+$/, "");

const resolveApiBaseUrl = () => {
  const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();

  if (configuredBaseUrl) {
    return trimTrailingSlash(configuredBaseUrl);
  }

  if (typeof window !== "undefined") {
    const hostname = window.location.hostname.toLowerCase();

    if (hostname === "easysmartlearningwithveeru.tech" || hostname.endsWith(".vercel.app")) {
      return "https://api.easysmartlearningwithveeru.tech/api";
    }
  }

  return "http://localhost:5000/api";
};

const API_BASE_URL = resolveApiBaseUrl();

const executeRequest = async (path: string, token: string | undefined, options: RequestInit = {}) => {
  const isFormData = options.body instanceof FormData;
  const shouldSetJsonHeader = !isFormData && options.body !== undefined;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(shouldSetJsonHeader ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ message: "API request failed" }));
    throw new Error(errorData.message || "API request failed");
  }

  if (response.status === 204) return null;
  return response.json();
};

const request = async (path: string, options: RequestInit = {}) => {
  await waitForAuthReady();
  const user = firebaseAuth.currentUser ?? (await waitForCurrentUser());
  const token = await user?.getIdToken();
  return executeRequest(path, token, options);
};

// Used when the Firebase User object is already available (e.g. right after sign-in/sign-up)
// so we don't race the global currentUser singleton.
const requestAs = async (firebaseUser: { getIdToken: () => Promise<string> }, path: string, options: RequestInit = {}) => {
  const token = await firebaseUser.getIdToken();
  return executeRequest(path, token, options);
};

export const apiClient = {
  get: (path: string) => request(path, { method: "GET" }),
  post: (path: string, body?: unknown) =>
    request(path, {
      method: "POST",
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
    }),
  patch: (path: string, body?: unknown) =>
    request(path, {
      method: "PATCH",
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
    }),
  delete: (path: string) => request(path, { method: "DELETE" }),
  // Token-pinned variants — pass the Firebase User directly to avoid currentUser race
  postAs: (firebaseUser: { getIdToken: () => Promise<string> }, path: string, body?: unknown) =>
    requestAs(firebaseUser, path, {
      method: "POST",
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
    }),
};
