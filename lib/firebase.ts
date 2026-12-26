import { stagingConfig } from "./staging";
import { getApp, getApps, initializeApp } from "firebase/app";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { connectAuthEmulator, getAuth } from "firebase/auth";

const staging = process.env.NEXT_PUBLIC_STORE_ENV === "staging";
const demo = !staging && process.env.NEXT_PUBLIC_STORE_ENV !== "production";
const firebaseConfig = demo ? {
  projectId: "demo-graduation-morocco",
  apiKey: "demo-key",
  authDomain: "localhost",
  appId: "demo-app",
} : staging ? stagingConfig(process.env.NEXT_PUBLIC_STAGE_PROJECT_ID,
  process.env.NEXT_PUBLIC_STAGE_API_KEY, process.env.NEXT_PUBLIC_STAGE_APP_ID) : {
  apiKey: "AIzaSyCr3ddxHE-oqLsS6pLZuzMxTIGrpDXjCWQ",
  authDomain: "graduation-morocco-app.firebaseapp.com",
  projectId: "graduation-morocco-app",
  storageBucket: "graduation-morocco-app.firebasestorage.app",
  messagingSenderId: "628763831557",
  appId: "1:628763831557:web:74dfb1b27433f8e7e9db6c",
};

const existing = getApps().find(app => app.name === "store-client");
const app = existing ? getApp("store-client") : initializeApp(firebaseConfig,"store-client");
if (app.options.projectId !== firebaseConfig.projectId) throw new Error("Store configuration mismatch");

export const db = getFirestore(app);
export const auth = getAuth(app);

if (demo && !existing) {
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
}
