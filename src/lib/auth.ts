
import { useSyncExternalStore } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type AuthState = {
  ready: boolean;
  user: User | null;
};

const SERVER_STATE: AuthState = {
  ready: false,
  user: null,
};

let state: AuthState = SERVER_STATE;
let started = false;
let onAuthEvent: (event: string) => void = () => {};

const subscribers = new Set<() => void>();

function setAuthState(next: AuthState) {
  state = next;
  subscribers.forEach((callback) => callback());
}

export type BrowserSupabaseKeyCheck =
  | { valid: true; kind: "publishable" | "anon" | "unconfigured" }
  | { valid: false; kind: "sb_secret" | "service_role" };

function decodeJwtRoleSafely(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const json =
      typeof atob === "function"
        ? atob(padded)
        : Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(json) as { role?: unknown };
    return typeof payload?.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

export function inspectBrowserSupabaseKey(
  rawKey: string | undefined = import.meta.env[
    "VITE_SUPABASE_PUBLISHABLE_KEY"
  ] as string | undefined,
): BrowserSupabaseKeyCheck {
  const trimmed = rawKey?.trim() ?? "";
  if (!trimmed) {
    return { valid: true, kind: "unconfigured" };
  }

  if (trimmed.startsWith("sb_secret_")) {
    return { valid: false, kind: "sb_secret" };
  }

  if (trimmed.startsWith("sb_publishable_")) {
    return { valid: true, kind: "publishable" };
  }

  const role = decodeJwtRoleSafely(trimmed);
  if (role === "service_role" || role === "supabase_admin") {
    return { valid: false, kind: "service_role" };
  }

  return { valid: true, kind: "anon" };
}

export function startAuth(
  onChange: (event: string) => void,
): () => void {
  onAuthEvent = onChange;

  if (!started) {
    started = true;

    const keyCheck = inspectBrowserSupabaseKey();
    if (!keyCheck.valid) {
      console.error("[auth] misconfigured browser API key", {
        kind: keyCheck.kind,
      });
    }

    supabase.auth.onAuthStateChange((event, session) => {
      const allowedEvents = [
        "INITIAL_SESSION",
        "SIGNED_IN",
        "SIGNED_OUT",
        "USER_UPDATED",
        "PASSWORD_RECOVERY",
        "TOKEN_REFRESHED",
      ];

      if (!allowedEvents.includes(event)) return;

      const nextUser = session?.user ?? null;
      const prevUserId = state.user?.id ?? null;
      const nextUserId = nextUser?.id ?? null;
      const userChanged = prevUserId !== nextUserId;
      const shouldUpdate =
        !state.ready ||
        userChanged ||
        event === "USER_UPDATED" ||
        event === "PASSWORD_RECOVERY" ||
        event === "SIGNED_OUT";

      console.info("[auth] state change", {
        event,
        hasSession: Boolean(session),
        hasUser: Boolean(nextUser),
        userChanged,
      });

      if (shouldUpdate) {
        setAuthState({
          ready: true,
          user: nextUser,
        });
      }

      onAuthEvent(event);
    });
  }

  // Do not unsubscribe during React StrictMode cleanup.
  return () => {};
}

export function useAuth(): AuthState {
  return useSyncExternalStore(
    (callback) => {
      subscribers.add(callback);
      return () => subscribers.delete(callback);
    },
    () => state,
    () => SERVER_STATE,
  );
}

export function safePath(path: string | undefined): string {
  if (
    path &&
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.includes("\\") &&
    path !== "/auth" &&
    !path.startsWith("/auth?") &&
    !path.startsWith("/auth/")
  ) {
    return path;
  }

  return "/exchange";
}
