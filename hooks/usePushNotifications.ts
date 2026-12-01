"use client";

import { useState, useEffect, useCallback } from "react";
import { Capacitor } from "@capacitor/core";

const VAPID_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
  "BJtjXcn7pd0xvjjnkL1YCKz4jIB_ja4a5_dX0pa4Jpi9SdWU0xdIV4WARYRETbGA7bUxgxxxGjQe4tayLgprUCc";

const FCM_TOKEN_STORAGE_KEY = "moneydocs_fcm_token";

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const array = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    array[i] = rawData.charCodeAt(i);
  }
  return array.buffer;
}

export type PushPermission = "default" | "granted" | "denied" | "unsupported";

export function usePushNotifications() {
  const [permission, setPermission] = useState<PushPermission>("default");
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [swRegistration, setSwRegistration] = useState<ServiceWorkerRegistration | null>(null);

  const isNative = typeof window !== "undefined" && Capacitor.isNativePlatform();

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (isNative) {
      let active = true;
      (async () => {
        try {
          const { PushNotifications } = await import("@capacitor/push-notifications");
          const status = await PushNotifications.checkPermissions();
          if (!active) return;

          const mapped: PushPermission =
            status.receive === "granted"
              ? "granted"
              : status.receive === "denied"
              ? "denied"
              : "default";
          setPermission(mapped);

          const savedToken = localStorage.getItem(FCM_TOKEN_STORAGE_KEY);
          if (mapped === "granted" && savedToken) {
            setIsSubscribed(true);
          }

          await PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
            const targetUrl = action.notification?.data?.url;
            if (typeof targetUrl === "string" && targetUrl.startsWith("/")) {
              window.location.href = targetUrl;
            }
          });
        } catch (err) {
          console.error("Capacitor PushNotifications init failed:", err);
          if (active) setPermission("unsupported");
        }
      })();

      return () => {
        active = false;
      };
    }

    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPermission("unsupported");
      return;
    }

    setPermission(Notification.permission as PushPermission);

    // Register service worker
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(async (reg) => {
        setSwRegistration(reg);
        // Check if already subscribed
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          setIsSubscribed(true);
          setPermission("granted");
        }
      })
      .catch((err) => console.error("SW registration failed:", err));
  }, [isNative]);

  const subscribe = useCallback(async () => {
    if (isNative) {
      setIsRegistering(true);
      try {
        const { PushNotifications } = await import("@capacitor/push-notifications");
        let permStatus = await PushNotifications.checkPermissions();

        if (permStatus.receive === "prompt" || permStatus.receive === "prompt-with-rationale") {
          permStatus = await PushNotifications.requestPermissions();
        }

        if (permStatus.receive !== "granted") {
          setPermission("denied");
          return false;
        }
        setPermission("granted");

        const token = await new Promise<string>((resolve, reject) => {
          let settled = false;
          const timer = setTimeout(() => {
            if (!settled) {
              settled = true;
              reject(new Error("Timed out waiting for FCM registration token"));
            }
          }, 15000);

          PushNotifications.addListener("registration", (t) => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve(t.value);
            }
          });

          PushNotifications.addListener("registrationError", (err) => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(err);
            }
          });

          PushNotifications.register().catch((err) => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(err);
            }
          });
        });

        const res = await fetch("/api/notifications/push-subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fcmToken: token,
            userAgent: navigator.userAgent,
          }),
        });

        if (res.ok) {
          localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token);
          setIsSubscribed(true);
          return true;
        }
        return false;
      } catch (err) {
        console.error("Native push subscribe error:", err);
        return false;
      } finally {
        setIsRegistering(false);
      }
    }

    if (!swRegistration) return false;
    setIsRegistering(true);
    try {
      const existing = await swRegistration.pushManager.getSubscription();
      if (existing) {
        await existing.unsubscribe();
      }

      const perm = await Notification.requestPermission();
      setPermission(perm as PushPermission);
      if (perm !== "granted") {
        setIsRegistering(false);
        return false;
      }

      const subscription = await swRegistration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });

      const res = await fetch("/api/notifications/push-subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          userAgent: navigator.userAgent,
        }),
      });

      if (res.ok) {
        setIsSubscribed(true);
        return true;
      }
      return false;
    } catch (err) {
      console.error("Push subscribe error:", err);
      return false;
    } finally {
      setIsRegistering(false);
    }
  }, [isNative, swRegistration]);

  const unsubscribe = useCallback(async () => {
    if (isNative) {
      const token = localStorage.getItem(FCM_TOKEN_STORAGE_KEY);
      try {
        if (token) {
          await fetch("/api/notifications/push-subscribe", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: `fcm:${token}` }),
          });
          localStorage.removeItem(FCM_TOKEN_STORAGE_KEY);
        }
        const { PushNotifications } = await import("@capacitor/push-notifications");
        await PushNotifications.unregister();
        setIsSubscribed(false);
      } catch (err) {
        console.error("Native push unsubscribe error:", err);
      }
      return;
    }

    if (!swRegistration) return;
    const sub = await swRegistration.pushManager.getSubscription();
    if (!sub) return;
    try {
      await fetch("/api/notifications/push-subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      });
      await sub.unsubscribe();
      setIsSubscribed(false);
    } catch (err) {
      console.error("Push unsubscribe error:", err);
    }
  }, [isNative, swRegistration]);

  return { permission, isSubscribed, isRegistering, subscribe, unsubscribe };
}
