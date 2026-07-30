import type {
  AuthSessionInfo,
  LoginRequest,
  LoginResult,
  LogoutResult,
} from "#shared/api/types";

/** The auth endpoints' URLs and bodies live here, mirroring useDocumentsApi. */
export function useAuth() {
  function login(password: string): Promise<LoginResult> {
    const body: LoginRequest = { password };

    return $fetch<LoginResult>("/api/auth/login", { method: "POST", body });
  }

  function logout(): Promise<LogoutResult> {
    return $fetch<LogoutResult>("/api/auth/logout", { method: "POST" });
  }

  return { login, logout };
}

/** Whether this instance is password-protected — drives the sign-out control. */
export function useAuthSessionInfo() {
  return useFetch<AuthSessionInfo>("/api/auth/session");
}
