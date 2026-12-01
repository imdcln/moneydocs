import { cert, getApps, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { getMessaging, type Messaging } from "firebase-admin/messaging";

let warnedMissingConfig = false;

/**
 * Returns an initialized Firebase Admin Messaging instance if
 * FIREBASE_SERVICE_ACCOUNT_KEY is configured, or null otherwise.
 */
export function getFirebaseMessaging(): Messaging | null {
  if (getApps().length > 0) {
    return getMessaging();
  }

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) {
    if (!warnedMissingConfig) {
      warnedMissingConfig = true;
      console.warn(
        "FIREBASE_SERVICE_ACCOUNT_KEY not configured. Native Android/iOS FCM push notifications will be skipped."
      );
    }
    return null;
  }

  try {
    const serviceAccount = JSON.parse(raw) as ServiceAccount;
    initializeApp({
      credential: cert(serviceAccount),
    });
    return getMessaging();
  } catch (err) {
    console.error("Failed to initialize Firebase Admin:", err);
    return null;
  }
}
