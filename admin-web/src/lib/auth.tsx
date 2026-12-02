import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";

interface AuthState {
  token: string | null;
  officerName: string;
  loading: boolean;
  error: string | null;
  reauth: (name?: string) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem("nivaran_officer_token")
  );
  const [officerName, setOfficerName] = useState<string>("District Duty Officer");
  const [loading, setLoading] = useState<boolean>(!token);
  const [error, setError] = useState<string | null>(null);

  const reauth = async (name = "District Duty Officer") => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getOfficerToken(name);
      localStorage.setItem("nivaran_officer_token", res.access_token);
      setToken(res.access_token);
      setOfficerName(res.display_name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect to backend");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!token) {
      void reauth();
    }
  }, [token]);

  return (
    <AuthContext.Provider value={{ token, officerName, loading, error, reauth }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
