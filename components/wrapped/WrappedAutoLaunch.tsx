"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

interface WrappedAutoLaunchProps {
  userEmail: string;
  isPublicWindow: boolean;
  wrappedYear: number;
}

export function getWrappedSeenKey(year: number, email: string): string {
  return `dclne_wrapped_seen_${year}_${email.trim().toLowerCase()}`;
}

export function hasSeenWrapped(year: number, email: string): boolean {
  if (typeof window === "undefined" || !email) return true;
  const key = getWrappedSeenKey(year, email);
  try {
    if (window.localStorage.getItem(key) === "1") return true;
  } catch {
    // Ignore storage access errors
  }
  try {
    const encodedKey = encodeURIComponent(key);
    const match = document.cookie
      .split(";")
      .map((part) => part.trim())
      .some((part) => part === `${encodedKey}=1`);
    if (match) return true;
  } catch {
    // Ignore cookie access errors
  }
  return false;
}

export function markWrappedSeen(year: number, email: string): void {
  if (typeof window === "undefined" || !email) return;
  const key = getWrappedSeenKey(year, email);
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Ignore storage access errors
  }
  try {
    // Persist for 45 days so the full Dec 30 to Jan 30 window is covered
    document.cookie = `${encodeURIComponent(key)}=1; path=/; max-age=3888000; SameSite=Lax`;
  } catch {
    // Ignore cookie access errors
  }
}

export default function WrappedAutoLaunch({
  userEmail,
  isPublicWindow,
  wrappedYear,
}: WrappedAutoLaunchProps) {
  const router = useRouter();
  const pathname = usePathname();
  const triggeredRef = useRef(false);

  useEffect(() => {
    if (!isPublicWindow || !userEmail || triggeredRef.current) return;
    if (pathname === "/wrapped" || pathname?.startsWith("/auth")) return;

    if (!hasSeenWrapped(wrappedYear, userEmail)) {
      triggeredRef.current = true;
      markWrappedSeen(wrappedYear, userEmail);
      router.push("/wrapped");
    }
  }, [isPublicWindow, pathname, router, userEmail, wrappedYear]);

  return null;
}
