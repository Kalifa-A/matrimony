"use client";

export const AUTH_CHANGE_EVENT = "auth-change";
const USER_STORAGE_KEY = "user";
const TOKEN_STORAGE_KEY = "user_token";

export interface StoredUser {
  _id: string;
  id?: string;
  name: string;
  email?: string;
  hasPaid?: boolean;
  [key: string]: any;
}

export function getStoredUser<T = StoredUser>(): T | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    localStorage.removeItem(USER_STORAGE_KEY);
    return null;
  }
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function saveUserAuth(user?: Record<string, any> | null, token?: string | null) {
  if (typeof window === "undefined") return;
  if (user) {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  }
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function clearUserAuth() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(USER_STORAGE_KEY);
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function resolvePhotoUrl(photo: string | undefined | null, apiUrl: string): string {
  if (!photo) return "";
  if (photo.startsWith("http://") || photo.startsWith("https://")) return photo;
  const cleanApi = apiUrl.replace(/\/$/, "");
  return photo.startsWith("/") ? `${cleanApi}${photo}` : `${cleanApi}/${photo}`;
}

export function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getAuthToken();

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  return fetch(input, {
    ...init,
    headers,
    credentials: "include",
  });
}

export type SessionCheckResult =
  | { status: "authenticated"; user: StoredUser }
  | { status: "unauthenticated" }
  | { status: "aborted" }
  | { status: "error"; httpStatus?: number };

export async function verifyUserSession(
  apiUrl: string,
  signal?: AbortSignal
): Promise<SessionCheckResult> {
  try {
    const res = await authFetch(`${apiUrl}/api/auth/me`, {
      cache: "no-store",
      signal,
    });

    if (res.ok) {
      const user = await res.json();
      if (typeof window !== "undefined" && user) {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
      }
      return { status: "authenticated", user };
    }

    // Only treat explicit 401/404 as invalid/expired session.
    // Transient errors (429 rate-limit, 500/502/503 cold starts) must NOT log the user out.
    if (res.status === 401 || res.status === 404) {
      return { status: "unauthenticated" };
    }

    return { status: "error", httpStatus: res.status };
  } catch (err: any) {
    if (err?.name === "AbortError") {
      return { status: "aborted" };
    }
    return { status: "error" };
  }
}

