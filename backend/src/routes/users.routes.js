import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { auth as firebaseAuth } from "../lib/firebase-admin.js";
import { sendInstructorApprovalEmail, sendInstructorRejectionEmail } from "../services/email.service.js";
import { createDoc, deleteDoc, getDoc, listDocs, updateDoc } from "../utils/firestore.js";

const router = Router();

router.use(requireAuth);

router.get(
  "/",
  requireRoles("admin"),
  asyncHandler(async (_req, res) => {
    const users = await listDocs("users");
    res.json(users);
  }),
);

router.get(
  "/instructors",
  requireRoles("admin"),
  asyncHandler(async (_req, res) => {
    const instructors = await listDocs("users", [["role", "==", "instructor"]]);
    res.json(instructors);
  }),
);

router.get(
  "/students",
  requireRoles("admin", "instructor"),
  asyncHandler(async (_req, res) => {
    const students = await listDocs("users", [["role", "==", "student"]]);
    res.json(students);
  }),
);

router.post(
  "/instructors",
  requireRoles("admin"),
  asyncHandler(async (req, res) => {
    const { uid, email, displayName } = req.body;
    if (!uid || !email || !displayName) {
      return res.status(400).json({ message: "uid, email, displayName are required" });
    }

    const instructor = await createDoc(
      "users",
      {
        uid,
        email,
        displayName,
        role: "instructor",
        status: "active",
      },
      uid,
    );

    res.status(201).json(instructor);
  }),
);

router.patch(
  "/instructors/:id/approve",
  requireRoles("admin"),
  asyncHandler(async (req, res) => {
    const instructor = await getDoc("users", req.params.id);
    if (!instructor || instructor.role !== "instructor") {
      return res.status(404).json({ message: "Instructor not found" });
    }

    const updated = await updateDoc("users", req.params.id, {
      status: "active",
      approvedAt: new Date().toISOString(),
      approvedBy: req.user.uid,
    });

    try {
      void sendInstructorApprovalEmail({ recipient: updated.email, instructorName: updated.displayName });
    } catch (err) {
      console.error("Failed to send instructor approval email", err);
    }

    res.json(updated);
  }),
);

router.patch(
  "/instructors/:id/reject",
  requireRoles("admin"),
  asyncHandler(async (req, res) => {
    const instructor = await getDoc("users", req.params.id);
    if (!instructor || instructor.role !== "instructor") {
      return res.status(404).json({ message: "Instructor not found" });
    }

    const updated = await updateDoc("users", req.params.id, {
      status: "rejected",
      rejectedAt: new Date().toISOString(),
      rejectedBy: req.user.uid,
    });

    try {
      void sendInstructorRejectionEmail({ recipient: updated.email, instructorName: updated.displayName });
    } catch (err) {
      console.error("Failed to send instructor rejection email", err);
    }

    res.json(updated);
  }),
);

router.patch(
  "/instructors/:id",
  requireRoles("admin"),
  asyncHandler(async (req, res) => {
    const instructor = await getDoc("users", req.params.id);
    if (!instructor || instructor.role !== "instructor") {
      return res.status(404).json({ message: "Instructor not found" });
    }

    const updates = {
      ...(req.body.displayName ? { displayName: String(req.body.displayName) } : {}),
      ...(req.body.email ? { email: String(req.body.email) } : {}),
      ...(req.body.status ? { status: String(req.body.status) } : {}),
    };

    if (!Object.keys(updates).length) {
      return res.status(400).json({ message: "No valid fields provided" });
    }

    const updated = await updateDoc("users", req.params.id, updates);
    res.json(updated);
  }),
);

router.delete(
  "/instructors/:id",
  requireRoles("admin"),
  asyncHandler(async (req, res) => {
    const instructor = await getDoc("users", req.params.id);
    if (!instructor || instructor.role !== "instructor") {
      return res.status(404).json({ message: "Instructor not found" });
    }

    await deleteDoc("users", req.params.id);
    try {
      await firebaseAuth.deleteUser(req.params.id);
    } catch (error) {
      console.error("Failed to delete Firebase user", error);
    }

    res.status(204).send();
  }),
);

router.get(
  "/instructor/my-courses",
  requireRoles("instructor"),
  asyncHandler(async (req, res) => {
    const courses = await listDocs("courses", [["instructorId", "==", req.user.uid]]);
    res.json(courses);
  }),
);

router.get(
  "/instructor/my-students",
  requireRoles("instructor"),
  asyncHandler(async (req, res) => {
    const enrollments = await listDocs("enrollments", [["instructorId", "==", req.user.uid]]);
    const studentIds = [...new Set(enrollments.map((enrollment) => enrollment.studentId))];

    const students = [];
    for (const studentId of studentIds) {
      const student = await getDoc("users", studentId);
      if (student) students.push(student);
    }

    res.json(students);
  }),
);

router.get(
  "/student/my-courses",
  requireRoles("student"),
  asyncHandler(async (req, res) => {
    const enrollments = await listDocs("enrollments", [["studentId", "==", req.user.uid]]);
    const courses = [];

    for (const enrollment of enrollments) {
      const course = await getDoc("courses", enrollment.courseId);
      if (course) {
        courses.push({
          ...course,
          enrollmentId: enrollment.id,
          progressPercent: enrollment.progressPercent ?? 0,
          enrolledAt: enrollment.enrolledAt ?? null,
        });
      }
    }

    res.json(courses);
  }),
);

router.post(
  "/students",
  requireRoles("admin", "instructor"),
  asyncHandler(async (req, res) => {
    const { email, displayName, password } = req.body;
    if (!email || !displayName) {
      return res.status(400).json({ message: "email and displayName are required" });
    }

    const firebaseUser = await firebaseAuth.createUser({
      email,
      displayName,
      password: password || Math.random().toString(36).slice(2) + "Aa1!",
    });

    const student = await createDoc(
      "users",
      {
        uid: firebaseUser.uid,
        email,
        displayName,
        role: "student",
        status: "active",
      },
      firebaseUser.uid,
    );

    res.status(201).json(student);
  }),
);

router.patch(
  "/students/:id",
  requireRoles("admin", "instructor"),
  asyncHandler(async (req, res) => {
    const student = await getDoc("users", req.params.id);
    if (!student || student.role !== "student") {
      return res.status(404).json({ message: "Student not found" });
    }

    const updated = await updateDoc("users", req.params.id, req.body);
    res.json(updated);
  }),
);

router.delete(
  "/students/:id",
  requireRoles("admin", "instructor"),
  asyncHandler(async (req, res) => {
    const student = await getDoc("users", req.params.id);
    if (!student || student.role !== "student") {
      return res.status(404).json({ message: "Student not found" });
    }

    await deleteDoc("users", req.params.id);
    try {
      await firebaseAuth.deleteUser(req.params.id);
    } catch (error) {
      console.error("Failed to delete Firebase user", error);
    }

    res.status(204).send();
  }),
);

router.patch(
  "/:id",
  requireRoles("admin"),
  asyncHandler(async (req, res) => {
    const updated = await updateDoc("users", req.params.id, req.body);
    res.json(updated);
  }),
);

export default router;
