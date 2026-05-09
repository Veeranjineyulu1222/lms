import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { createDoc, deleteDoc, getDoc, listDocs, updateDoc } from "../utils/firestore.js";
import { courseSchema, enrollmentSchema, lessonSchema, moduleSchema } from "../utils/validators.js";
import { sendCourseAssignedEmail, sendEnrollmentEmail } from "../services/email.service.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/",
  requireRoles("admin", "instructor"),
  asyncHandler(async (req, res) => {
    const payload = courseSchema.parse(req.body);
    const created = await createDoc("courses", {
      ...payload,
      instructorId: req.user.role === "instructor" ? req.user.uid : payload.instructorId,
      createdAt: payload.createdAt ?? new Date().toISOString(),
    });
    res.status(201).json(created);
  }),
);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const courses = await listDocs("courses");
    if (req.user.role === "student") {
      return res.json(courses.filter((course) => course.status === "published"));
    }
    if (req.user.role === "instructor") {
      return res.json(
        courses.filter(
          (course) => course.instructorId === req.user.uid || course.status === "published",
        ),
      );
    }
    return res.json(courses);
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const course = await getDoc("courses", req.params.id);
    if (!course) return res.status(404).json({ message: "Course not found" });
    res.json(course);
  }),
);

router.patch(
  "/:id",
  requireRoles("admin", "instructor"),
  asyncHandler(async (req, res) => {
    const existing = await getDoc("courses", req.params.id);
    if (!existing) return res.status(404).json({ message: "Course not found" });
    if (req.user.role === "instructor" && existing.instructorId !== req.user.uid) {
      return res.status(403).json({ message: "Can only edit your assigned courses" });
    }
    const updated = await updateDoc("courses", req.params.id, req.body);
    res.json(updated);
  }),
);

router.delete(
  "/:id",
  requireRoles("admin"),
  asyncHandler(async (req, res) => {
    await deleteDoc("courses", req.params.id);
    res.status(204).send();
  }),
);

router.post(
  "/:id/assign-instructor",
  requireRoles("admin"),
  asyncHandler(async (req, res) => {
    const { instructorId } = req.body;
    if (!instructorId) return res.status(400).json({ message: "instructorId is required" });

    const course = await getDoc("courses", req.params.id);
    if (!course) return res.status(404).json({ message: "Course not found" });

    const instructor = await getDoc("users", instructorId);
    if (!instructor || instructor.role !== "instructor") {
      return res.status(400).json({ message: "Invalid instructor" });
    }

    const updated = await updateDoc("courses", req.params.id, { instructorId });
    await sendCourseAssignedEmail({ recipient: instructor.email, courseTitle: updated.title });

    res.json(updated);
  }),
);

router.post(
  "/:id/modules",
  requireRoles("instructor", "admin"),
  asyncHandler(async (req, res) => {
    const course = await getDoc("courses", req.params.id);
    if (!course) return res.status(404).json({ message: "Course not found" });
    if (req.user.role === "instructor" && course.instructorId !== req.user.uid) {
      return res.status(403).json({ message: "Can only add modules to your assigned courses" });
    }

    const payload = moduleSchema.parse({ ...req.body, courseId: req.params.id });
    const module = await createDoc("modules", payload);
    res.status(201).json(module);
  }),
);

router.get(
  "/:id/modules",
  asyncHandler(async (req, res) => {
    const modules = await listDocs("modules", [["courseId", "==", req.params.id]]);
    res.json(modules);
  }),
);

router.post(
  "/:id/lessons",
  requireRoles("instructor", "admin"),
  asyncHandler(async (req, res) => {
    const course = await getDoc("courses", req.params.id);
    if (!course) return res.status(404).json({ message: "Course not found" });
    if (req.user.role === "instructor" && course.instructorId !== req.user.uid) {
      return res.status(403).json({ message: "Can only add lessons to your assigned courses" });
    }

    const payload = lessonSchema.parse({ ...req.body, courseId: req.params.id });
    const lesson = await createDoc("lessons", payload);
    res.status(201).json(lesson);
  }),
);

router.get(
  "/:id/lessons",
  asyncHandler(async (req, res) => {
    const lessons = await listDocs("lessons", [["courseId", "==", req.params.id]]);
    res.json(lessons);
  }),
);

router.post(
  "/:id/enrollments",
  requireRoles("admin", "instructor", "student"),
  asyncHandler(async (req, res) => {
    const studentId = req.user.role === "student" ? req.user.uid : req.body.studentId;
    const payload = enrollmentSchema.parse({
      ...req.body,
      courseId: req.params.id,
      studentId,
    });

    const course = await getDoc("courses", payload.courseId);
    const student = await getDoc("users", payload.studentId);

    if (!course || !student) {
      return res.status(404).json({ message: "Course or student not found" });
    }

    const enrollment = await createDoc("enrollments", {
      ...payload,
      instructorId: course.instructorId,
      enrolledBy: req.user.uid,
      progressPercent: 0,
      status: "active",
      enrolledAt: new Date().toISOString(),
    });

    try {
      await sendEnrollmentEmail({
        recipient: student.email,
        courseTitle: course.title,
        role: student.role,
        courseId: req.params.id,
      });
    } catch (error) {
      console.error("Enrollment email failed", error);
    }

    res.status(201).json(enrollment);
  }),
);

router.get(
  "/:id/enrollments",
  requireRoles("admin", "instructor"),
  asyncHandler(async (req, res) => {
    const course = await getDoc("courses", req.params.id);
    if (!course) return res.status(404).json({ message: "Course not found" });
    if (req.user.role === "instructor" && course.instructorId !== req.user.uid) {
      return res.status(403).json({ message: "Can only view enrollments for your assigned courses" });
    }

    const enrollments = await listDocs("enrollments", [["courseId", "==", req.params.id]]);
    res.json(enrollments);
  }),
);

export default router;
