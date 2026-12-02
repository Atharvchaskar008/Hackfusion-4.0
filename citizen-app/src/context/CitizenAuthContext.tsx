import React, { createContext, useContext, useState } from "react";
import { citizenApi, getDefaultApiBaseUrl } from "../api/client";

interface CitizenAuthContextValue {
  baseUrl: string;
  setBaseUrl: (url: string) => void;
  token: string | null;
  citizenName: string;
  citizenPhone: string;
  loading: boolean;
  error: string | null;
  signInDemo: (name: string, phone: string) => Promise<void>;
  signOut: () => void;
}

const CitizenAuthContext = createContext<CitizenAuthContextValue | null>(null);

export function CitizenAuthProvider({ children }: { children: React.ReactNode }) {
  const [baseUrl, setBaseUrl] = useState<string>(getDefaultApiBaseUrl());
  const [token, setToken] = useState<string | null>(null);
  const [citizenName, setCitizenName] = useState("Asha Patil");
  const [citizenPhone, setCitizenPhone] = useState("+919876543210");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signInDemo = async (name: string, phone: string) => {
    setLoading(true);
    setError(null);
    try {
      const cleanName = name.trim() || "Nanded Citizen";
      const cleanPhone = phone.trim();
      const userId = `citizen-${cleanPhone || cleanName.toLowerCase().replace(/\s+/g, "-")}`;
      const res = await citizenApi.getCitizenToken(baseUrl, {
        user_id: userId,
        name: cleanName,
        phone: cleanPhone || undefined,
      });
      setCitizenName(cleanName);
      setCitizenPhone(cleanPhone);
      setToken(res.access_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect to backend");
    } finally {
      setLoading(false);
    }
  };

  const signOut = () => {
    setToken(null);
  };

  return (
    <CitizenAuthContext.Provider
      value={{
        baseUrl,
        setBaseUrl,
        token,
        citizenName,
        citizenPhone,
        loading,
        error,
        signInDemo,
        signOut,
      }}
    >
      {children}
    </CitizenAuthContext.Provider>
  );
}

export function useCitizenAuth(): CitizenAuthContextValue {
  const ctx = useContext(CitizenAuthContext);
  if (!ctx) {
    throw new Error("useCitizenAuth must be used inside CitizenAuthProvider");
  }
  return ctx;
}
