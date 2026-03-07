import { Router } from "express";
import { asyncHandler } from "../utils/async-handler.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { createDoc, listDocs } from "../utils/firestore.js";
import { forumPostSchema, replySchema } from "../utils/validators.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/posts",
  requireRoles("student", "instructor", "admin"),
  asyncHandler(async (req, res) => {
    const payload = forumPostSchema.parse(req.body);
    const post = await createDoc("forum_posts", {
      ...payload,
      authorId: req.user.uid,
      role: req.user.role,
      likes: 0,
      replyCount: 0,
      isPinned: false,
    });
    res.status(201).json(post);
  }),
);

router.get(
  "/posts",
  asyncHandler(async (req, res) => {
    const { courseId } = req.query;
    const filters = courseId ? [["courseId", "==", String(courseId)]] : [];
    const posts = await listDocs("forum_posts", filters);
    res.json(posts);
  }),
);

router.post(
  "/posts/:postId/replies",
  requireRoles("student", "instructor", "admin"),
  asyncHandler(async (req, res) => {
    const payload = replySchema.parse({ ...req.body, postId: req.params.postId });
    const reply = await createDoc("replies", {
      ...payload,
      authorId: req.user.uid,
      role: req.user.role,
    });
    res.status(201).json(reply);
  }),
);

router.get(
  "/posts/:postId/replies",
  asyncHandler(async (req, res) => {
    const replies = await listDocs("replies", [["postId", "==", req.params.postId]]);
    res.json(replies);
  }),
);

export default router;
