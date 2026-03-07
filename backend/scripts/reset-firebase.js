import { auth, db } from "../src/lib/firebase-admin.js";

const BATCH_SIZE = 400;

const deleteCollection = async (collectionRef) => {
  while (true) {
    const snapshot = await collectionRef.limit(BATCH_SIZE).get();
    if (snapshot.empty) {
      break;
    }

    const batch = db.batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
};

const deleteAllFirestoreData = async () => {
  const collections = await db.listCollections();
  for (const collection of collections) {
    await deleteCollection(collection);
  }
};

const deleteAllAuthUsers = async () => {
  let nextPageToken;

  do {
    const result = await auth.listUsers(1000, nextPageToken);
    if (result.users.length > 0) {
      await auth.deleteUsers(result.users.map((user) => user.uid));
    }
    nextPageToken = result.pageToken;
  } while (nextPageToken);
};

const run = async () => {
  try {
    console.log("Reset started: deleting Firestore data...");
    await deleteAllFirestoreData();
    console.log("Firestore data deleted.");

    console.log("Deleting Firebase Authentication users...");
    await deleteAllAuthUsers();
    console.log("Firebase Authentication users deleted.");

    console.log("Reset complete.");
    process.exit(0);
  } catch (error) {
    console.error("Reset failed:", error);
    process.exit(1);
  }
};

run();
