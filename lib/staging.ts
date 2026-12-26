export function stagingConfig(id?: string, key?: string, appId?: string) {
  if (!id || !/^[a-z][a-z0-9-]{1,20}-staging$/.test(id) || id.startsWith("demo-")
    || !key?.trim() || !appId || !/^1:\d+:web:[a-zA-Z0-9]+$/.test(appId)) {
    throw new Error("Separate Firebase staging project not configured");
  }
  return { projectId:id, apiKey:key, appId, authDomain:id+".firebaseapp.com" };
}

export function verifyServiceProject(expected:string, actual:unknown, email:unknown) {
  if (expected !== actual || typeof email !== "string" ||
    !email.endsWith("@"+expected+".iam.gserviceaccount.com")) {
    throw new Error("Firebase service project mismatch");
  }
}
