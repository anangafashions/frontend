
export type AuthResponse = {
  tokenType: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  userId: number;
  fullName: string;
  email: string;
  role: "CUSTOMER" | "ADMIN";
};

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8081";

export type StoredAuth = AuthResponse;

const AUTH_STORAGE_KEY = "ananga.auth";
const ADMIN_AUTH_STORAGE_KEY = "ananga.admin.auth";
const AUTH_CHANGE_EVENT = "ananga-auth-changed";
const ADMIN_AUTH_CHANGE_EVENT = "ananga-admin-auth-changed";

export function getStoredAuth(): StoredAuth | null {
  if (typeof window === "undefined") return null;

  try {
    let value = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!value) {
      // One-time migration from legacy sessionStorage
      const legacy = sessionStorage.getItem(AUTH_STORAGE_KEY);
      if (legacy) {
        localStorage.setItem(AUTH_STORAGE_KEY, legacy);
        sessionStorage.removeItem(AUTH_STORAGE_KEY);
        value = legacy;
      }
    }
    if (!value) return null;
    const parsed = JSON.parse(value) as StoredAuth;
    // Never leak an ADMIN session into the customer storefront
    if (parsed?.role === "ADMIN") {
      if (!localStorage.getItem(ADMIN_AUTH_STORAGE_KEY)) {
        localStorage.setItem(ADMIN_AUTH_STORAGE_KEY, value);
      }
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function storeAuth(auth: AuthResponse): void {
  if (auth.role === "ADMIN") {
    storeAdminAuth(auth);
    return;
  }
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
  sessionStorage.removeItem(AUTH_STORAGE_KEY);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

export function clearAuth(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

/* ── Dedicated Admin Console Session (fully isolated from customer storefront) ── */
export function getStoredAdminAuth(): StoredAuth | null {
  if (typeof window === "undefined") return null;

  try {
    const value = localStorage.getItem(ADMIN_AUTH_STORAGE_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as StoredAuth;
    return parsed?.role === "ADMIN" ? parsed : null;
  } catch {
    return null;
  }
}

export function storeAdminAuth(auth: AuthResponse): void {
  localStorage.setItem(ADMIN_AUTH_STORAGE_KEY, JSON.stringify(auth));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ADMIN_AUTH_CHANGE_EVENT));
  }
}

export function clearAdminAuth(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem(ADMIN_AUTH_STORAGE_KEY);
    window.dispatchEvent(new Event(ADMIN_AUTH_CHANGE_EVENT));
  }
}

async function postAuth<T>(path: string, body: unknown): Promise<T> {
  let response: Response;

  try {
    response = await fetch(
      `${API_BASE_URL.replace(/\/$/, "")}/api/auth/${path}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      },
    );
  } catch {
    throw new Error(
      "Cannot connect to auth-service. Check that Spring Boot is running on port 8081 and that CORS allows the frontend origin.",
    );
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.detail ||
        data?.message ||
        (response.status === 401 && path === "login"
          ? "Invalid email or password. Please check your password and try again."
          : data?.error) ||
        (response.status === 409
          ? "An account with this email already exists."
          : `Authentication request failed (HTTP ${response.status}).`),
    );
  }

  return data as T;
}

export function registerCustomer(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return postAuth<AuthResponse>("register", input);
}

export function loginUser(input: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return postAuth<AuthResponse>("login", input);
}

export type PasswordResetResponse = {
  message: string;
  expiresInSeconds: number;
  mailProvider: string;
  devOtp: string | null;
};

export function requestPasswordResetOtp(
  email: string,
): Promise<PasswordResetResponse> {
  return postAuth<PasswordResetResponse>("password-reset/request", { email });
}

export function confirmPasswordReset(input: {
  email: string;
  otp: string;
  newPassword: string;
}): Promise<PasswordResetResponse> {
  return postAuth<PasswordResetResponse>("password-reset/confirm", input);
}

export function requestOtpLogin(email: string): Promise<PasswordResetResponse> {
  return postAuth<PasswordResetResponse>("otp-login/request", { email });
}

export function verifyOtpLogin(input: {
  email: string;
  otp: string;
}): Promise<AuthResponse> {
  return postAuth<AuthResponse>("otp-login/verify", input);
}

export async function checkAdminAccess(
  accessToken: string,
): Promise<boolean> {
  const response = await fetch(
    `${API_BASE_URL.replace(/\/$/, "")}/api/auth/admin/check`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    },
  );

  return response.ok;
}

export async function refreshAuthSession(): Promise<StoredAuth | null> {
  const current = getStoredAuth();
  if (!current?.refreshToken) return null;

  try {
    const refreshed = await postAuth<AuthResponse>("refresh", {
      refreshToken: current.refreshToken,
    });
    storeAuth(refreshed);
    return refreshed;
  } catch {
    return null;
  }
}

export async function logoutUser(): Promise<void> {
  const auth = getStoredAuth();

  if (!auth) {
    clearAuth();
    return;
  }

  try {
    await fetch(`${API_BASE_URL.replace(/\/$/, "")}/api/auth/logout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.accessToken}`,
      },
      body: JSON.stringify({ refreshToken: auth.refreshToken }),
      cache: "no-store",
    });
  } finally {
    clearAuth();
  }
}

export async function refreshAdminAuthSession(): Promise<StoredAuth | null> {
  const current = getStoredAdminAuth();
  if (!current?.refreshToken) return null;

  try {
    const refreshed = await postAuth<AuthResponse>("refresh", {
      refreshToken: current.refreshToken,
    });
    if (refreshed.role !== "ADMIN") {
      clearAdminAuth();
      return null;
    }
    storeAdminAuth(refreshed);
    return refreshed;
  } catch {
    return null;
  }
}

export async function logoutAdminUser(): Promise<void> {
  const auth = getStoredAdminAuth();

  if (!auth) {
    clearAdminAuth();
    return;
  }

  try {
    await fetch(`${API_BASE_URL.replace(/\/$/, "")}/api/auth/logout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.accessToken}`,
      },
      body: JSON.stringify({ refreshToken: auth.refreshToken }),
      cache: "no-store",
    });
  } finally {
    clearAdminAuth();
  }
}
