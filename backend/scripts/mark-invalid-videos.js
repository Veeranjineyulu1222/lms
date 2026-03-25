import { db } from "../src/lib/firebase-admin.js";
import { validateVideoRecordForTranscript } from "../src/services/video-url.service.js";

const run = async () => {
  try {
    const snapshot = await db.collection("videos").get();
    if (snapshot.empty) {
      console.log("No video records found.");
      process.exit(0);
    }

    let invalidCount = 0;
    const batch = db.batch();

    snapshot.docs.forEach((doc) => {
      const data = doc.data();
      const validation = validateVideoRecordForTranscript(data);

      if (!validation.ok) {
        invalidCount += 1;
        batch.set(
          doc.ref,
          {
            invalidVideoData: true,
            invalidVideoReason: validation.reason,
            updatedAt: new Date().toISOString(),
          },
          { merge: true },
        );
      }
    });

    if (invalidCount > 0) {
      await batch.commit();
    }

    console.log(`Invalid video records marked: ${invalidCount}`);
    process.exit(0);
  } catch (error) {
    console.error("Failed to mark invalid videos:", error);
    process.exit(1);
  }
};

run();
