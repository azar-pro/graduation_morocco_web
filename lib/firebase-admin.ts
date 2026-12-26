import "server-only";
import { stagingConfig, verifyServiceProject } from "./staging";

import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

function getServiceAccount(staging:boolean) {
  const raw = staging ? process.env.STAGE_SERVICE_ACCOUNT_JSON : process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not configured.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON.");
  }

  if (
    !parsed ||
    typeof parsed !== "object" ||
    !("project_id" in parsed) ||
    !("client_email" in parsed) ||
    !("private_key" in parsed)
  ) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is missing required service-account fields.");
  }

  return parsed as Parameters<typeof cert>[0];
}

function getAdminApp() {
  const staging = process.env.NEXT_PUBLIC_STORE_ENV === "staging";
  const demo = !staging && process.env.NEXT_PUBLIC_STORE_ENV !== "production";
  const existing = getApps().find(app=>app.name==="store-admin");
  if(existing) return existing;

  if(demo && process.env.FIRESTORE_EMULATOR_HOST==="127.0.0.1:8080" && process.env.GCLOUD_PROJECT==="demo-graduation-morocco"){
    return initializeApp({projectId:"demo-graduation-morocco"}, "store-admin");
  }
  if(demo || process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Store not configured");
  if(staging && (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_AUTH_EMULATOR_HOST))
    throw new Error("Mixed Firebase environments");
  const serviceAccount = getServiceAccount(staging);
  const data = serviceAccount as unknown as { project_id: string; client_email:string };
  if(staging) {
    const expected=stagingConfig(process.env.NEXT_PUBLIC_STAGE_PROJECT_ID,
      process.env.NEXT_PUBLIC_STAGE_API_KEY, process.env.NEXT_PUBLIC_STAGE_APP_ID);
    verifyServiceProject(expected.projectId,data.project_id,data.client_email);
  } else if (data.project_id !== "graduation-morocco-app") throw new Error("Store not configured");
  return initializeApp({
    credential: cert(serviceAccount),
    projectId: String(data.project_id),
  }, "store-admin");
}

export function getAdminFirestore() {
  return getFirestore(getAdminApp());
}
