import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, onAuthStateChanged } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyDXUGjNQArkGaKeHDzkCQ3OGXvAVVQt_00",
  authDomain: "user-managment-ba5af.firebaseapp.com",
  projectId: "user-managment-ba5af",
  storageBucket: "user-managment-ba5af.firebasestorage.app",
  messagingSenderId: "308194992773",
  appId: "1:308194992773:web:eaae9611af0e66923c7fec",
  measurementId: "G-GRD3DPHBDH",
};

const app = initializeApp(firebaseConfig);

export const firebaseAuth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

let authReadyPromise: Promise<void> | null = null;

export const waitForAuthReady = () => {
  if (authReadyPromise) {
    return authReadyPromise;
  }

  authReadyPromise = new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(firebaseAuth, () => {
      unsubscribe();
      resolve();
    });
  });

  return authReadyPromise;
};
