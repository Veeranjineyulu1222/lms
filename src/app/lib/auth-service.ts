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

// Helpers that pin API calls to a specific Firebase User, avoiding the
// global currentUser race that happens right after sign-in / sign-up.
const enrollFaceDescriptorAs = async (user: User, descriptor: number[]) => {
  await apiClient.postAs(user, "/auth/face-enroll", { descriptor });
};

const enrollFaceDescriptorWithRetryAs = async (user: User, descriptor: number[], retries = 3) => {
  let lastError: unknown;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await enrollFaceDescriptorAs(user, descriptor);
      return;
    } catch (error) {
      lastError = error;
      if (attempt < retries) await new Promise((r) => setTimeout(r, 250 * attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Face enrollment failed");
};

const verifyFaceDescriptorAs = async (user: User, descriptor: number[]) => {
  return apiClient.postAs(user, "/auth/face-verify", { descriptor }) as Promise<{
    matched: boolean;
    distance: number;
    threshold: number;
  }>;
};

const verifyOrEnrollFaceDescriptorAs = async (user: User, descriptor: number[]) => {
  try {
    return await verifyFaceDescriptorAs(user, descriptor);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.toLowerCase().includes("face authentication is not enrolled")
    ) {
      await enrollFaceDescriptorWithRetryAs(user, descriptor);
      return verifyFaceDescriptorAs(user, descriptor);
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

const syncUser = async (user: User, role: UserRole): Promise<SyncedUser> => {
  const payload = {
    role,
    displayName: user.displayName || user.email?.split("@")[0] || "User",
    photoURL: user.photoURL || "",
  };

  return apiClient.post("/auth/sync-user", payload);
};

export const authService = {
  async signInWithEmail(email: string, password: string, descriptor?: number[]) {
    const result = await signInWithEmailAndPassword(firebaseAuth, email, password);
    const profile = await getCurrentProfile();

    if (profile?.role === "instructor" && profile?.status === "rejected") {
      await signOut(firebaseAuth);
      throw new Error(instructorRejectedMessage);
    }

    const isAdmin = profile?.role === "admin";

    if (!isAdmin && (!descriptor || descriptor.length !== 128)) {
      await signOut(firebaseAuth);
      throw new Error("Face verification is required for email sign-in.");
    }

    if (!isAdmin) {
      const verification = await verifyOrEnrollFaceDescriptorAs(result.user, descriptor as number[]);
      if (!verification.matched) {
        await signOut(firebaseAuth);
        throw new Error(faceMismatchMessage);
      }
    }

    const user = await syncUser(result.user, profile?.role ?? "student");
    return user;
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

      if (params.descriptor?.length === 128) {
        await enrollFaceDescriptorWithRetryAs(result.user, params.descriptor);
      } else {
        throw new Error("Face enrollment is required during sign-up.");
      }

      const user = await syncUser(result.user, params.role);
      return user;
    } catch (error) {
      try {
        await deleteUser(result.user);
      } catch {
        // Ignore cleanup failures and keep the original error for user-facing feedback.
      }
      await signOut(firebaseAuth);
      throw error;
    }
  },

  async signUpWithGoogle(params: {
    role: UserRole;
    descriptor?: number[];
  }) {
    const result = await signInWithPopup(firebaseAuth, googleProvider);

    try {
      if (params.descriptor?.length === 128) {
        await enrollFaceDescriptorWithRetryAs(result.user, params.descriptor);
      } else {
        throw new Error("Face enrollment is required during Google sign-up.");
      }

      const user = await syncUser(result.user, params.role);
      return user;
    } catch (error) {
      try {
        await deleteUser(result.user);
      } catch {
        // Ignore cleanup failures and keep the original error for user-facing feedback.
      }
      await signOut(firebaseAuth);
      throw error;
    }
  },

  async signInWithGoogle(role: UserRole = "student", descriptor?: number[]) {
    const result = await signInWithPopup(firebaseAuth, googleProvider);
    const profile = await getCurrentProfile();

    if (profile?.role === "instructor" && profile?.status === "rejected") {
      await signOut(firebaseAuth);
      throw new Error(instructorRejectedMessage);
    }

    const isAdmin = profile?.role === "admin";
    if (!isAdmin && (!descriptor || descriptor.length !== 128)) {
      await signOut(firebaseAuth);
      throw new Error("Face verification is required for Google sign-in.");
    }

    if (!isAdmin) {
      const verification = await verifyOrEnrollFaceDescriptorAs(result.user, descriptor as number[]);
      if (!verification.matched) {
        await signOut(firebaseAuth);
        throw new Error(faceMismatchMessage);
      }
    }

    return syncUser(result.user, profile?.role ?? role);
  },

  async logout() {
    await signOut(firebaseAuth);
  },
};
