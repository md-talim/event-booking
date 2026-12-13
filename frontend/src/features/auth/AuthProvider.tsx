import {
  createContext,
  useContext,
  useCallback,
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
function decodeTokenPayload(token: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((part) => !part)) {
    throw new Error("Invalid token");
  }

  const payload = parts[1].replaceAll("-", "+").replaceAll("_", "/");
  return JSON.parse(atob(payload));
}

function validateClaims({
  sub,
  role,
  exp,
}: Record<string, unknown>): Omit<Session, "token"> {
  if (typeof sub !== "string" || !sub) throw new Error("Invalid session");
  if (role !== "user" && role !== "admin") throw new Error("Invalid session");
  if (typeof exp !== "number" || !Number.isSafeInteger(exp)) {
    throw new Error("Invalid session");
  }

  const expiresAt = exp * 1000;
  if (expiresAt <= Date.now()) throw new Error("Invalid session");
  return { id: sub, role, expiresAt };
}

function readSession(token: string): Session {
  const claims = decodeTokenPayload(token);
  return { token, ...validateClaims(claims) };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(null);
  const currentSessionRef = useRef<Session | null>(null);

  const replaceSession = useCallback(
    (next: Session | null) => {
      currentSessionRef.current = next;
      client.clear();
      setSession(next);
    },
    [client],
  );

  const logout = useCallback(() => {
    replaceSession(null);
    navigate("/login", { replace: true });
  }, [replaceSession, navigate]);

  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(
      logout,
      Math.max(0, session.expiresAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [session, logout]);

  async function authenticatedRequest<T>(
    path: string,
    options?: Omit<RequestOptions, "token">,
  ) {
    if (!session || session !== currentSessionRef.current) {
      throw new ApiError(401, "Unauthorized");
    }

    if (session.expiresAt <= Date.now()) {
      logout();
      throw new ApiError(401, "Unauthorized");
    }

    try {
      return await request<T>(path, { ...options, token: session.token });
    } catch (error) {
      const unauthorized = error instanceof ApiError && error.status === 401;
      if (unauthorized && session === currentSessionRef.current) logout();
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
