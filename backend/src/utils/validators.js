import { z } from "zod";

export const syncUserSchema = z.object({
  role: z.enum(["admin", "instructor", "student"]),
  displayName: z.string().min(1),
  photoURL: z.string().optional().default(""),
});

export const firebaseLoginSchema = z.object({
  idToken: z.string().min(10),
  role: z.enum(["admin", "instructor", "student"]).optional(),
  displayName: z.string().optional(),
  photoURL: z.string().optional(),
});

export const faceDescriptorSchema = z
  .array(z.number().finite())
  .length(128, "Face descriptor must contain 128 values");

export const faceEnrollSchema = z.object({
  descriptor: faceDescriptorSchema,
});

export const faceVerifySchema = z.object({
  descriptor: faceDescriptorSchema,
  threshold: z.number().min(0.2).max(0.8).optional(),
});

export const courseSchema = z.object({
  title: z.string().min(3),
  description: z.string().min(5),
  category: z.string().min(2),
  price: z.number().nonnegative(),
  isFree: z.boolean(),
  instructorId: z.string().optional(),
  status: z.enum(["draft", "published"]).default("draft"),
});

export const moduleSchema = z.object({
  courseId: z.string(),
  title: z.string().min(2),
  order: z.number().int().nonnegative(),
});

export const lessonSchema = z.object({
  moduleId: z.string(),
  courseId: z.string(),
  title: z.string().min(2),
  contentType: z.enum(["video", "text", "quiz"]),
  videoId: z.string().optional(),
  durationSec: z.number().int().nonnegative().default(0),
  order: z.number().int().nonnegative(),
});

export const enrollmentSchema = z.object({
  courseId: z.string(),
  studentId: z.string(),
});

export const quizSchema = z.object({
  courseId: z.string(),
  title: z.string().min(2),
  timeLimitMinutes: z.number().int().positive(),
  passingScore: z.number().min(0).max(100).default(70),
});

export const questionSchema = z.object({
  quizId: z.string(),
  question: z.string().min(3),
  options: z.array(z.string().min(1)).min(2),
  correctAnswerIndex: z.number().int().nonnegative(),
});

export const forumPostSchema = z.object({
  courseId: z.string(),
  title: z.string().min(3),
  content: z.string().min(5),
});

export const replySchema = z.object({
  postId: z.string(),
  content: z.string().min(2),
});

export const liveClassSchema = z.object({
  courseId: z.string(),
  title: z.string().min(2),
  scheduledAt: z.string(),
  meetingLink: z.string().url(),
  provider: z.enum(["zoom", "google_meet"]),
});

export const videoProgressSchema = z.object({
  videoId: z.string(),
  lessonId: z.string(),
  watchedSeconds: z.number().nonnegative(),
  totalSeconds: z.number().positive(),
  completed: z.boolean().default(false),
  antiSkipPassed: z.boolean().default(false),
});

