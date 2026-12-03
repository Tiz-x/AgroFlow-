import type {
  RegisterPayload,
  LoginPayload,
  AuthResponse,
} from "../types/auth";
import { BASE_URL } from "./apiConfig";

// ── "Just logged in" flag key ───────────
const JUST_LOGGED_IN_KEY = "agf_just_logged_in";
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export class ApiError extends Error {
  status: number;
  kind: "server" | "timeout" | "network" | "invalid_response";
  constructor(message: string, status = 0, kind: ApiError["kind"] = "server") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.kind = kind;
  }
}

function messageForStatus(status: number): string {
  if (status === 429) return "Too many attempts. Please wait a minute and try again.";
  if (status === 502 || status === 503 || status === 504)
    return "The server is starting up. Please try again in a few seconds.";
  if (status >= 500) return "Something went wrong. Please try again shortly.";
  return "Something went wrong. Please try again.";
}

// Turns any error into the text the user should see
export function authErrorMessage(err: unknown, context: "login" | "register"): string {
  if (err instanceof ApiError) {
    if (err.kind !== "server") return err.message; // timeout, network, bad response
    if (context === "login" && err.status === 401) {
      return "Incorrect email, phone number or password.";
    }
    return err.message; // the server's own message (suspended, email taken, etc.)
  }
  return "Something went wrong. Please try again.";
}

/* ── Real API request ──────────────────────────────────── */
async function request<T>(endpoint: string, options: RequestInit): Promise<T> {
  const controller = new AbortController();
  // 30s because Render's free tier can take a while to wake up
  const timeout = setTimeout(() => controller.abort(), 30000);

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${endpoint}`, {
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      ...options,
    });
  } catch (error: any) {
    clearTimeout(timeout);
    if (error?.name === "AbortError") {
      throw new ApiError(
        "The server is taking too long to respond. It may be waking up, so please try again in a few seconds.",
        0,
        "timeout",
      );
    }
    throw new ApiError(
      "Can't reach the server. Check your internet connection and try again.",
      0,
      "network",
    );
  }
  clearTimeout(timeout);

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* body wasn't JSON */
  }

  if (!res.ok) {
    throw new ApiError(
      data?.error ?? data?.message ?? messageForStatus(res.status),
      res.status,
      "server",
    );
  }
  if (data === null) {
    throw new ApiError("The server sent an unexpected response. Please try again.", res.status, "invalid_response");
  }
  return data as T;
}

function clearStoredSession() {
  localStorage.removeItem("agf_token");
  localStorage.removeItem("agf_user");
  localStorage.removeItem("agf_session_time");
  sessionStorage.removeItem(JUST_LOGGED_IN_KEY);
}

/* ── Auth Service ──────────────────────────────────────── */
export const authService = {
  register: async (payload: RegisterPayload): Promise<AuthResponse> => {
    return request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: payload.fullName,
        email: payload.email,
        phone: payload.phone,
        password: payload.password,
        role: payload.role,
        location: payload.location, 
      }),
    });
  },

  login: async (payload: LoginPayload): Promise<AuthResponse> => {
  return request<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({
      identifier: payload.identifier,
      password: payload.password,
    }),
  });
},

  saveSession: (res: AuthResponse) => {
    localStorage.setItem("agf_token", res.token);
    localStorage.setItem("agf_user", JSON.stringify(res.user));
    localStorage.setItem("agf_session_time", Date.now().toString());
    sessionStorage.setItem(JUST_LOGGED_IN_KEY, "1");
  },

  // Update token + user after a mode switch. Only raises the "welcome" flag
  // (onboarding slides + choice modal) when explicitly asked to.
  updateSession: (token: string, user: any, opts?: { showWelcome?: boolean }) => {
    localStorage.setItem("agf_token", token);
    localStorage.setItem("agf_user", JSON.stringify(user));
    localStorage.setItem("agf_session_time", Date.now().toString());
    if (opts?.showWelcome) sessionStorage.setItem(JUST_LOGGED_IN_KEY, "1");
  },

  // Returns true exactly once per login — reading it clears it
  consumeJustLoggedIn: (): boolean => {
    const flag = sessionStorage.getItem(JUST_LOGGED_IN_KEY);
    if (flag) {
      sessionStorage.removeItem(JUST_LOGGED_IN_KEY);
      return true;
    }
    return false;
  },

  // Refresh timestamp every time user opens the app
  refreshSession: () => {
    if (localStorage.getItem("agf_token")) {
      localStorage.setItem("agf_session_time", Date.now().toString());
    }
  },

  // Check if session is still valid (within 7 days)
  isSessionValid: (): boolean => {
    const token = localStorage.getItem("agf_token");
    const savedTime = localStorage.getItem("agf_session_time");
    if (!token || !savedTime) return false;

    const started = parseInt(savedTime, 10);
    // A non-numeric timestamp made `elapsed` NaN, and `NaN > duration` is
    // false — so a corrupt value was treated as a valid session forever.
    if (!Number.isFinite(started)) {
      clearStoredSession();
      return false;
    }

    if (Date.now() - started > SESSION_DURATION_MS) {
      // Expired — clear everything
      clearStoredSession();
      return false;
    }
    return true;
  },

  getToken: () => localStorage.getItem("agf_token"),

  getUser: () => {
    const raw = localStorage.getItem("agf_user");
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      // Corrupted storage used to throw here and break the whole app on boot,
      // with no way for the user to recover except clearing site data.
      console.error("Stored user data was unreadable — clearing it");
      localStorage.removeItem("agf_user");
      return null;
    }
  },

  setUser: (user: any) => {
    localStorage.setItem("agf_user", JSON.stringify(user));
  },

  clearSession: () => {
    clearStoredSession();
  },

  isLoggedIn: (): boolean => {
    return !!localStorage.getItem("agf_token");
  },
};

/* ── Content images from backend ───────────────────────── */
export async function getContentImages(): Promise<Record<string, string>> {
  try {
    const res = await fetch(`${BASE_URL}/content`);
    const data = await res.json();
    const map: Record<string, string> = {};
    if (data.images) {
      data.images.forEach((img: { key: string; imageUrl: string }) => {
        map[img.key] = img.imageUrl;
      });
    }
    return map;
  } catch {
    return {};
  }
}