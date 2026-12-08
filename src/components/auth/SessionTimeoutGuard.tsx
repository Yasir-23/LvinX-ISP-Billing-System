"use client";

import { useEffect, useRef } from "react";
import { signOut } from "next-auth/react";

export const INACTIVITY_LIMIT_MS = 60 * 60 * 1000; // 1 hour
export const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
export const CHECK_INTERVAL_MS = 30 * 1000; // 30 seconds
export const ACTIVITY_THROTTLE_MS = 10 * 1000; // 10 seconds

export const LAST_ACTIVITY_KEY = "isp_billing_last_activity_at";
export const SESSION_LOGIN_KEY = "isp_billing_session_login_at";
export const SESSION_USER_KEY = "isp_billing_session_user_id";

const ACTIVITY_EVENTS = [
  "mousemove",
  "keydown",
  "mousedown",
  "scroll",
  "touchstart",
] as const;

export function clearSessionTimeoutStorage(): void {
  try {
    window.localStorage.removeItem(LAST_ACTIVITY_KEY);
    window.localStorage.removeItem(SESSION_LOGIN_KEY);
    window.localStorage.removeItem(SESSION_USER_KEY);
  } catch {
    // Ignore storage access errors
  }
}

function readTimestamp(key: string): number | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function SessionTimeoutGuard({ userId }: { userId: string }) {
  const lastWriteRef = useRef<number>(0);
  const hasSignedOutRef = useRef<boolean>(false);

  useEffect(() => {
    hasSignedOutRef.current = false;
    const now = Date.now();

    const triggerTimeoutSignOut = () => {
      if (hasSignedOutRef.current) return;
      hasSignedOutRef.current = true;
      clearSessionTimeoutStorage();
      void signOut({ callbackUrl: "/login?reason=timeout" });
    };

    try {
      const storedUser = window.localStorage.getItem(SESSION_USER_KEY);
      const storedLoginAt = readTimestamp(SESSION_LOGIN_KEY);
      const storedLastActivityAt = readTimestamp(LAST_ACTIVITY_KEY);

      if (
        storedUser === userId &&
        storedLoginAt !== null &&
        storedLastActivityAt !== null
      ) {
        if (
          now - storedLastActivityAt > INACTIVITY_LIMIT_MS ||
          now - storedLoginAt > SESSION_MAX_AGE_MS
        ) {
          triggerTimeoutSignOut();
          return;
        }
      } else {
        window.localStorage.setItem(SESSION_USER_KEY, userId);
        window.localStorage.setItem(SESSION_LOGIN_KEY, String(now));
        window.localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
        lastWriteRef.current = now;
      }
    } catch {
      // Ignore storage access errors
    }

    const handleActivity = () => {
      if (hasSignedOutRef.current) return;
      const current = Date.now();
      if (current - lastWriteRef.current < ACTIVITY_THROTTLE_MS) {
        return;
      }
      lastWriteRef.current = current;
      try {
        window.localStorage.setItem(LAST_ACTIVITY_KEY, String(current));
      } catch {
        // Ignore storage access errors
      }
    };

    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, handleActivity, { passive: true });
    }

    const intervalId = window.setInterval(() => {
      const current = Date.now();
      const loginAt = readTimestamp(SESSION_LOGIN_KEY);
      const lastActivityAt = readTimestamp(LAST_ACTIVITY_KEY);

      if (
        (lastActivityAt !== null &&
          current - lastActivityAt > INACTIVITY_LIMIT_MS) ||
        (loginAt !== null && current - loginAt > SESSION_MAX_AGE_MS)
      ) {
        triggerTimeoutSignOut();
      }
    }, CHECK_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, handleActivity);
      }
    };
  }, [userId]);

  return null;
}
