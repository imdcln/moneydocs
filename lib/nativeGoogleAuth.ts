import { Capacitor } from "@capacitor/core";

export interface AuthStatusPayload {
  googleConfigured?: boolean;
  googleWebClientId?: string | null;
  googleIosClientId?: string | null;
}

export class NativeGoogleCancelledError extends Error {
  constructor() {
    super("Google sign-in was cancelled.");
    this.name = "NativeGoogleCancelledError";
  }
}

let initializedKey: string | null = null;

export function isNativeCapacitorApp(): boolean {
  return typeof window !== "undefined" && Capacitor.isNativePlatform();
}

function isUserCancelledError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  if (e.code === "USER_CANCELLED") return true;
  const msg = (e.message || "").toLowerCase();
  return msg.includes("cancel") || msg.includes("user_cancelled");
}

/**
 * Triggers the native OS Google account picker on Android/iOS via @capgo/capacitor-social-login
 * and returns a verified Google OpenID Connect ID token.
 */
export async function signInWithNativeGoogle(
  statusData?: AuthStatusPayload
): Promise<{ idToken: string }> {
  const status =
    statusData ??
    (await fetch("/api/auth/status")
      .then((r) => r.json())
      .catch(() => ({} as AuthStatusPayload)));

  if (!status.googleConfigured || !status.googleWebClientId) {
    throw new Error(
      "Google OAuth is not configured on this server. Please verify GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET."
    );
  }

  const platform = Capacitor.getPlatform();
  if (platform === "ios" && !status.googleIosClientId) {
    throw new Error(
      "iOS Google Sign-In is missing GOOGLE_IOS_CLIENT_ID on the server."
    );
  }

  const { SocialLogin } = await import("@capgo/capacitor-social-login");

  const configKey = `${status.googleWebClientId}|${status.googleIosClientId || ""}`;
  if (initializedKey !== configKey) {
    await SocialLogin.initialize({
      google: {
        webClientId: status.googleWebClientId,
        ...(status.googleIosClientId
          ? {
              iOSClientId: status.googleIosClientId,
              iOSServerClientId: status.googleWebClientId,
            }
          : {}),
      },
    });
    initializedKey = configKey;
  }

  const attemptLogin = async (style: "bottom" | "standard") => {
    const res = await SocialLogin.login({
      provider: "google",
      options: {
        scopes: ["email", "profile"],
        style,
      },
    });
    if (res.result.responseType !== "online" || !res.result.idToken) {
      throw new Error("Google did not return an ID token.");
    }
    return { idToken: res.result.idToken };
  };

  try {
    // Prefer Android's Credential Manager bottom sheet listing device accounts
    return await attemptLogin("bottom");
  } catch (err) {
    if (isUserCancelledError(err)) {
      throw new NativeGoogleCancelledError();
    }
    // If bottom-sheet finds no credentials or isn't supported, fall back to standard picker
    if (platform === "android") {
      try {
        return await attemptLogin("standard");
      } catch (fallbackErr) {
        if (isUserCancelledError(fallbackErr)) {
          throw new NativeGoogleCancelledError();
        }
        throw fallbackErr;
      }
    }
    throw err;
  }
}
