import axios from "axios";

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

const http = axios.create({
  baseURL: API_BASE_URL,
});

http.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const toError = (error: unknown) => {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;
    return new Error(typeof message === "string" ? message : "API request failed");
  }
  return error instanceof Error ? error : new Error("API request failed");
};

export const apiClient = {
  get: async (path: string) => {
    try {
      const response = await http.get(path);
      return response.data;
    } catch (error) {
      throw toError(error);
    }
  },
  post: async (path: string, body?: unknown) => {
    try {
      const response = await http.post(path, body ?? {});
      return response.data;
    } catch (error) {
      throw toError(error);
    }
  },
  patch: async (path: string, body?: unknown) => {
    try {
      const response = await http.patch(path, body ?? {});
      return response.data;
    } catch (error) {
      throw toError(error);
    }
  },
  delete: async (path: string) => {
    try {
      const response = await http.delete(path);
      return response.data;
    } catch (error) {
      throw toError(error);
    }
  },
  postPublic: async (path: string, body?: unknown) => {
    try {
      const response = await axios.post(`${API_BASE_URL}${path}`, body ?? {});
      return response.data;
    } catch (error) {
      throw toError(error);
    }
  },
};
