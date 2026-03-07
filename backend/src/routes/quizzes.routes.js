import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { createDoc, getDoc, listDocs } from "../utils/firestore.js";
import { questionSchema, quizSchema } from "../utils/validators.js";
import { sendQuizAvailableEmail } from "../services/email.service.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/",
  requireRoles("instructor", "admin"),
  asyncHandler(async (req, res) => {
    const payload = quizSchema.parse(req.body);
    const course = await getDoc("courses", payload.courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }
    if (req.user.role === "instructor" && course.instructorId !== req.user.uid) {
      return res.status(403).json({ message: "Can only create quizzes for your assigned courses" });
    }
    const quiz = await createDoc("quizzes", {
      ...payload,
      createdBy: req.user.uid,
      isPublished: false,
    });
    res.status(201).json(quiz);
  }),
);

router.post(
  "/:quizId/questions",
  requireRoles("instructor", "admin"),
  asyncHandler(async (req, res) => {
    const payload = questionSchema.parse({ ...req.body, quizId: req.params.quizId });
    const question = await createDoc("questions", payload);
    res.status(201).json(question);
  }),
);

router.get(
  "/course/:courseId",
  asyncHandler(async (req, res) => {
    const quizzes = await listDocs("quizzes", [["courseId", "==", req.params.courseId]]);
    res.json(quizzes);
  }),
);

router.get(
  "/:quizId/questions",
  asyncHandler(async (req, res) => {
    const questions = await listDocs("questions", [["quizId", "==", req.params.quizId]]);
    const sanitized = req.user.role === "student"
      ? questions.map(({ correctAnswerIndex, ...rest }) => rest)
      : questions;
    res.json(sanitized);
  }),
);

router.post(
  "/:quizId/publish",
  requireRoles("instructor", "admin"),
  asyncHandler(async (req, res) => {
    const quiz = await getDoc("quizzes", req.params.quizId);
    if (!quiz) return res.status(404).json({ message: "Quiz not found" });

    const course = await getDoc("courses", quiz.courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }
    if (req.user.role === "instructor" && course.instructorId !== req.user.uid) {
      return res.status(403).json({ message: "Can only publish quizzes for your assigned courses" });
    }

    const enrollments = await listDocs("enrollments", [["courseId", "==", quiz.courseId]]);
    for (const enrollment of enrollments) {
      const student = await getDoc("users", enrollment.studentId);
      if (student?.email) {
        try {
          await sendQuizAvailableEmail({
            recipient: student.email,
            quizTitle: quiz.title,
            courseTitle: course.title,
          });
        } catch (error) {
          console.error("Quiz email failed", error);
        }
      }
    }

    const updated = await createDoc("quizzes", { ...quiz, isPublished: true }, req.params.quizId);
    res.json(updated);
  }),
);

router.post(
  "/:quizId/attempt",
  requireRoles("student"),
  asyncHandler(async (req, res) => {
    const { answers, startedAt, submittedAt } = req.body;
    const questions = await listDocs("questions", [["quizId", "==", req.params.quizId]]);
    if (!questions.length) return res.status(400).json({ message: "Quiz has no questions" });

    let correct = 0;
    questions.forEach((question, index) => {
      if (Number(answers?.[index]) === Number(question.correctAnswerIndex)) {
        correct += 1;
      }
    });

    const scorePercent = Math.round((correct / questions.length) * 100);
    const attempt = await createDoc("quiz_attempts", {
      quizId: req.params.quizId,
      studentId: req.user.uid,
      answers,
      startedAt: startedAt || new Date().toISOString(),
      submittedAt: submittedAt || new Date().toISOString(),
      scorePercent,
      correctAnswers: correct,
      totalQuestions: questions.length,
    });

    res.status(201).json(attempt);
  }),
);

router.get(
  "/:quizId/results",
  requireRoles("student", "instructor", "admin"),
  asyncHandler(async (req, res) => {
    if (req.user.role === "student") {
      const attempts = await listDocs("quiz_attempts", [
        ["quizId", "==", req.params.quizId],
        ["studentId", "==", req.user.uid],
      ]);
      return res.json(attempts);
    }

    const attempts = await listDocs("quiz_attempts", [["quizId", "==", req.params.quizId]]);
    return res.json(attempts);
  }),
);

export default router;
