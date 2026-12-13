import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, request, type RequestOptions } from "@/api/client";

type Session = {
  token: string;
  id: string;
  role: "admin" | "user";
  expiresAt: number;
};
type Auth = {
  user: Pick<Session, "id" | "role"> | null;
  startSession: (token: string) => void;
  logout: () => void;
  authenticatedRequest: <T>(
    path: string,
    options?: Omit<RequestOptions, "token">,
  ) => Promise<T>;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("AuthProvider is missing");
  return auth;
}

// Claims drive navigation only. Express verifies the signature and permissions.
function readSession(token: string): Session {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !part))
    throw new Error("Invalid token");

  const { sub, role, exp } = JSON.parse(
    atob(parts[1].replaceAll("-", "+").replaceAll("_", "/")),
  );

  if (
    typeof sub !== "string" ||
    !sub ||
    !["user", "admin"].includes(role) ||
    !Number.isSafeInteger(exp) ||
    exp * 1000 <= Date.now()
  ) {
    throw new Error("Invalid session");
  }

  return { token, id: sub, role, expiresAt: exp * 1000 };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(null);
  // Ignore callbacks from requests started before a session change.
  const current = useRef<Session | null>(null);

  function replaceSession(next: Session | null) {
    current.current = next;
    client.clear();
    setSession(next);
  }

  function logout() {
    replaceSession(null);
    navigate("/login", { replace: true });
  }

  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(
      logout,
      Math.max(0, session.expiresAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [session]);

  async function authenticatedRequest<T>(
    path: string,
    options?: Omit<RequestOptions, "token">,
  ) {
    if (
      !session ||
      session !== current.current ||
      session.expiresAt <= Date.now()
    ) {
      if (session && session === current.current) logout();
      throw new ApiError(401, "Unauthorized");
    }
    try {
      return await request<T>(path, { ...options, token: session.token });
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        session === current.current
      )
        logout();
      throw error;
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user: session ? { id: session.id, role: session.role } : null,
        startSession: (token) => replaceSession(readSession(token)),
        logout,
        authenticatedRequest,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
