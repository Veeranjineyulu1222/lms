import { apiClient } from "./api-client";
import { faceAuth } from "./face-auth";

const normalizeFlag = (value: unknown) =>
  String(value ?? "false").trim().toLowerCase() === "true";

export const isFaceAuthEnabled = () => normalizeFlag(import.meta.env.VITE_FACE_AUTH_ENABLED);

export const captureFaceDescriptor = async (
  video: HTMLVideoElement,
  sampleCount = 3,
): Promise<number[] | null> => {
  if (!isFaceAuthEnabled()) {
    return null;
  }

  return faceAuth.captureDescriptor(video, sampleCount);
};

export const verifyFace = async (descriptor?: number[]) => {
  if (!isFaceAuthEnabled()) {
    return { matched: true, distance: 0, threshold: 0 };
  }

  if (!descriptor || descriptor.length !== 128) {
    throw new Error("Face verification is required.");
  }

  return apiClient.post("/auth/face-verify", { descriptor }) as Promise<{
    matched: boolean;
    distance: number;
    threshold: number;
  }>;
};
