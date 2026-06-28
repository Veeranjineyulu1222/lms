import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { createDoc, listDocs } from "../utils/firestore.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/",
  requireRoles("student", "admin"),
  asyncHandler(async (req, res) => {
    const { courseId, amount, currency = "USD", status = "paid", gateway = "manual" } = req.body;
    if (!courseId || !amount) {
      return res.status(400).json({ message: "courseId and amount are required" });
    }

    const payment = await createDoc("payments", {
      courseId,
      studentId: req.user.uid,
      amount,
      currency,
      status,
      gateway,
    });

    res.status(201).json(payment);
  }),
);

router.get(
  "/mine",
  asyncHandler(async (req, res) => {
    if (req.user.role === "admin") {
      const all = await listDocs("payments");
      return res.json(all);
    }
    const mine = await listDocs("payments", [["studentId", "==", req.user.uid]]);
    return res.json(mine);
  }),
);

export default router;
