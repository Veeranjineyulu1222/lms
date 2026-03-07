import { db, adminSdk } from "../lib/firebase-admin.js";

export const now = () => adminSdk.firestore.FieldValue.serverTimestamp();

export const createDoc = async (collection, data, id) => {
  const ref = id ? db.collection(collection).doc(id) : db.collection(collection).doc();
  await ref.set({ ...data, createdAt: now(), updatedAt: now() });
  const doc = await ref.get();
  return { id: doc.id, ...doc.data() };
};

export const updateDoc = async (collection, id, data) => {
  const ref = db.collection(collection).doc(id);
  await ref.update({ ...data, updatedAt: now() });
  const doc = await ref.get();
  return { id: doc.id, ...doc.data() };
};

export const deleteDoc = async (collection, id) => {
  await db.collection(collection).doc(id).delete();
};

export const getDoc = async (collection, id) => {
  const doc = await db.collection(collection).doc(id).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...doc.data() };
};

export const listDocs = async (collection, whereClauses = []) => {
  let query = db.collection(collection);
  for (const [field, op, value] of whereClauses) {
    query = query.where(field, op, value);
  }
  const snapshot = await query.get();
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
};
