// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/components/auth/LoginForm";
import {
  CHECK_INTERVAL_MS,
  INACTIVITY_LIMIT_MS,
  LAST_ACTIVITY_KEY,
  SESSION_LOGIN_KEY,
  SESSION_MAX_AGE_MS,
  SESSION_USER_KEY,
  SessionTimeoutGuard,
} from "@/components/auth/SessionTimeoutGuard";

const mockSignOut = vi.fn();

vi.mock("next-auth/react", () => ({
  signOut: (...args: unknown[]) => mockSignOut(...args),
}));

vi.mock("@/actions/auth", () => ({
  loginAction: vi.fn(),
}));

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-08T10:00:00.000Z"));
  const memoryStorage = createMemoryStorage();
  Object.defineProperty(window, "localStorage", {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("SessionTimeoutGuard & Login timeout banner", () => {
  it("keeps user signed in while active and auto-logs out after 1 hour of inactivity", () => {
    render(<SessionTimeoutGuard userId="user_1" />);

    // Move mouse at 30 minutes (extends inactivity window)
    act(() => {
      vi.advanceTimersByTime(30 * 60 * 1000);
      fireEvent.mouseMove(window);
    });
    expect(mockSignOut).not.toHaveBeenCalled();

    // Advance 45 minutes from last activity (still under 1 hour)
    act(() => {
      vi.advanceTimersByTime(45 * 60 * 1000);
    });
    expect(mockSignOut).not.toHaveBeenCalled();

    // Advance past 1 hour of inactivity + 30s interval check
    act(() => {
      vi.advanceTimersByTime(15 * 60 * 1000 + CHECK_INTERVAL_MS);
    });

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledWith({
      callbackUrl: "/login?reason=timeout",
    });
  });

  it("auto-logs out after 24 hours from login even with recent user activity", () => {
    render(<SessionTimeoutGuard userId="user_2" />);

    // Simulate periodic activity every 30 minutes for 23.5 hours
    for (let i = 0; i < 47; i += 1) {
      act(() => {
        vi.advanceTimersByTime(30 * 60 * 1000);
        fireEvent.keyDown(window, { key: "Enter" });
      });
    }
    expect(mockSignOut).not.toHaveBeenCalled();

    // Advance past 24h max session age + 30s check
    act(() => {
      vi.advanceTimersByTime(30 * 60 * 1000 + CHECK_INTERVAL_MS);
    });

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledWith({
      callbackUrl: "/login?reason=timeout",
    });
  });

  it("logs out immediately on mount if persisted localStorage timestamps already exceed limits", () => {
    const now = Date.now();
    window.localStorage.setItem(SESSION_USER_KEY, "user_3");
    window.localStorage.setItem(
      SESSION_LOGIN_KEY,
      String(now - SESSION_MAX_AGE_MS - 1000)
    );
    window.localStorage.setItem(
      LAST_ACTIVITY_KEY,
      String(now - INACTIVITY_LIMIT_MS - 1000)
    );

    render(<SessionTimeoutGuard userId="user_3" />);

    expect(mockSignOut).toHaveBeenCalledWith({
      callbackUrl: "/login?reason=timeout",
    });
  });

  it("renders friendly timeout banner on LoginForm and clears stale timeout storage", () => {
    window.localStorage.setItem(SESSION_USER_KEY, "user_old");
    window.localStorage.setItem(SESSION_LOGIN_KEY, "12345");
    window.localStorage.setItem(LAST_ACTIVITY_KEY, "12345");

    render(<LoginForm ispName="LvinX Fiber" reason="timeout" />);

    expect(
      screen.getByText(
        "Your session expired due to inactivity. Please sign in again."
      )
    ).toBeInTheDocument();
    expect(window.localStorage.getItem(SESSION_USER_KEY)).toBeNull();
    expect(window.localStorage.getItem(SESSION_LOGIN_KEY)).toBeNull();
    expect(window.localStorage.getItem(LAST_ACTIVITY_KEY)).toBeNull();
  });
});
