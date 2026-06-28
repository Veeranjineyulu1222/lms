import { createDoc, getDoc, updateDoc } from "../utils/firestore.js";

const DAILY_LIMIT = 5;

const getDayKey = () => new Date().toISOString().slice(0, 10);

export const chatRateLimit = async (req, res, next) => {
  if (!req.user?.uid) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const dayKey = getDayKey();
  const usageDocId = `${req.user.uid}_${dayKey}`;
  const existing = await getDoc("chat_daily_usage", usageDocId);

  if (!existing) {
    await createDoc(
      "chat_daily_usage",
      {
        userId: req.user.uid,
        date: dayKey,
        count: 1,
        limit: DAILY_LIMIT,
      },
      usageDocId,
    );

    req.chatUsage = {
      count: 1,
      limit: DAILY_LIMIT,
      remaining: DAILY_LIMIT - 1,
    };

    return next();
  }

  const currentCount = Number(existing.count ?? 0);
  if (currentCount >= DAILY_LIMIT) {
    return res.status(429).json({
      message: "Daily chat limit reached. Try again tomorrow.",
      limit: DAILY_LIMIT,
      remaining: 0,
    });
  }

  const nextCount = currentCount + 1;
  await updateDoc("chat_daily_usage", usageDocId, {
    count: nextCount,
    limit: DAILY_LIMIT,
    lastUsedAt: new Date().toISOString(),
  });

  req.chatUsage = {
    count: nextCount,
    limit: DAILY_LIMIT,
    remaining: Math.max(0, DAILY_LIMIT - nextCount),
  };

  return next();
};
