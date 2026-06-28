import { auth, db } from "../src/lib/firebase-admin.js";

const [email, password] = process.argv.slice(2);

if (!email || !password) {
  console.error("Usage: node scripts/create-admin.js <email> <password>");
  process.exit(1);
}

const run = async () => {
  try {
    let userRecord;

    try {
      userRecord = await auth.getUserByEmail(email);
      await auth.updateUser(userRecord.uid, {
        password,
        displayName: "Admin",
        emailVerified: true,
      });
    } catch (error) {
      if (error?.code !== "auth/user-not-found") {
        throw error;
      }

      userRecord = await auth.createUser({
        email,
        password,
        displayName: "Admin",
        emailVerified: true,
      });
    }

    await db.collection("users").doc(userRecord.uid).set(
      {
        uid: userRecord.uid,
        email,
        role: "admin",
        displayName: "Admin",
        photoURL: "",
        status: "active",
        lastLoginAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );

    console.log(`Admin account ready. uid=${userRecord.uid} email=${email}`);
    process.exit(0);
  } catch (error) {
    console.error("Failed to create admin account:", error);
    process.exit(1);
  }
};

run();
