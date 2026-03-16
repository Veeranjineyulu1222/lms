import {
  createUserWithEmailAndPassword,
  deleteUser,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from "firebase/auth";
import { apiClient } from "./api-client";
import { firebaseAuth, googleProvider } from "./firebase";

const saveBackendToken = (token: string) => {
  localStorage.setItem("token", token);
};

const clearBackendToken = () => {
  localStorage.removeItem("token");
};

const firebaseLogin = async (user: User, role?: UserRole) => {
  const idToken = await user.getIdToken();
  const response = (await apiClient.postPublic("/auth/firebase-login", {
    idToken,
    role,
    displayName: user.displayName || user.email?.split("@")[0] || "User",
    photoURL: user.photoURL || "",
  })) as { token: string; user: SyncedUser };

  saveBackendToken(response.token);
  return response.user;
};

const enrollFaceDescriptor = async (descriptor: number[]) => {
  await apiClient.post("/auth/face-enroll", { descriptor });
};

const enrollFaceDescriptorWithRetry = async (descriptor: number[], retries = 3) => {
  let lastError: unknown;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await enrollFaceDescriptor(descriptor);
      return;
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Face enrollment failed");
};

const verifyFaceDescriptor = async (descriptor: number[]) => {
  return apiClient.post("/auth/face-verify", { descriptor }) as Promise<{
    matched: boolean;
    distance: number;
    threshold: number;
  }>;
};

const verifyOrEnrollFaceDescriptor = async (descriptor: number[]) => {
  try {
    return await verifyFaceDescriptor(descriptor);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes("face authentication is not enrolled")
    ) {
      await enrollFaceDescriptorWithRetry(descriptor);
      return verifyFaceDescriptor(descriptor);
    }
    throw error;
  }
};

export type UserRole = "admin" | "instructor" | "student";

export interface SyncedUser {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status?: string;
}

const getCurrentProfile = async () => {
  try {
    return (await apiClient.get("/auth/me")) as SyncedUser;
  } catch {
    return null;
  }
};

const faceMismatchMessage =
  "Face verification mismatch. Do not try to log in to another user's account.";
export const instructorRejectedMessage =
  "Admin rejected your instructor request please try again";

export const authService = {
  async signInWithEmail(email: string, password: string, descriptor?: number[]) {
    const result = await signInWithEmailAndPassword(firebaseAuth, email, password);
    const profile = await firebaseLogin(result.user);

    if (profile?.role === "instructor" && profile?.status === "rejected") {
      await signOut(firebaseAuth);
      clearBackendToken();
      throw new Error(instructorRejectedMessage);
    }

    const isAdmin = profile?.role === "admin";

    if (!isAdmin && (!descriptor || descriptor.length !== 128)) {
      await signOut(firebaseAuth);
      clearBackendToken();
      throw new Error("Face verification is required for email sign-in.");
    }

    if (!isAdmin) {
      const verification = await verifyOrEnrollFaceDescriptor(descriptor as number[]);
      if (!verification.matched) {
        await signOut(firebaseAuth);
        clearBackendToken();
        throw new Error(faceMismatchMessage);
      }
    }

    return profile;
  },

  async signUpWithEmail(params: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    role: UserRole;
    descriptor?: number[];
  }) {
    const result = await createUserWithEmailAndPassword(
      firebaseAuth,
      params.email,
      params.password,
    );

    try {
      await updateProfile(result.user, {
        displayName: `${params.firstName} ${params.lastName}`.trim(),
      });

      const user = await firebaseLogin(result.user, params.role);

      if (params.descriptor?.length === 128) {
        await enrollFaceDescriptorWithRetry(params.descriptor);
      } else {
        throw new Error("Face enrollment is required during sign-up.");
      }

      return user;
    } catch (error) {
      try {
        await deleteUser(result.user);
      } catch {
        // Ignore cleanup failures and keep the original error for user-facing feedback.
      }
      await signOut(firebaseAuth);
      clearBackendToken();
      throw error;
    }
  },

  async signUpWithGoogle(params: {
    role: UserRole;
    descriptor?: number[];
  }) {
    const result = await signInWithPopup(firebaseAuth, googleProvider);

    try {
      const user = await firebaseLogin(result.user, params.role);

      if (params.descriptor?.length === 128) {
        await enrollFaceDescriptorWithRetry(params.descriptor);
      } else {
        throw new Error("Face enrollment is required during Google sign-up.");
      }

      return user;
    } catch (error) {
      try {
        await deleteUser(result.user);
      } catch {
        // Ignore cleanup failures and keep the original error for user-facing feedback.
      }
      await signOut(firebaseAuth);
      clearBackendToken();
      throw error;
    }
  },

  async signInWithGoogle(role: UserRole = "student", descriptor?: number[]) {
    const result = await signInWithPopup(firebaseAuth, googleProvider);
    const profile = await firebaseLogin(result.user, role);

    if (profile?.role === "instructor" && profile?.status === "rejected") {
      await signOut(firebaseAuth);
      clearBackendToken();
      throw new Error(instructorRejectedMessage);
    }

    const isAdmin = profile?.role === "admin";
    if (!isAdmin && (!descriptor || descriptor.length !== 128)) {
      await signOut(firebaseAuth);
      clearBackendToken();
      throw new Error("Face verification is required for Google sign-in.");
    }

    if (!isAdmin) {
      const verification = await verifyOrEnrollFaceDescriptor(descriptor as number[]);
      if (!verification.matched) {
        await signOut(firebaseAuth);
        clearBackendToken();
        throw new Error(faceMismatchMessage);
      }
    }

    return profile;
  },

  async logout() {
    clearBackendToken();
    await signOut(firebaseAuth);
  },
};
