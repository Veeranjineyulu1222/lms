import { firebaseAuth, waitForAuthReady } from "./firebase";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:5000/api";

const request = async (path: string, options: RequestInit = {}) => {
  await waitForAuthReady();
  const token = await firebaseAuth.currentUser?.getIdToken();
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
};
