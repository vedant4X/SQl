"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { SessionUser } from "@/server/auth/session";

interface SessionContextValue {
  user: SessionUser | null;
  googleSignIn: boolean;
  status: "loading" | "ready" | "error";
  setUser: React.Dispatch<React.SetStateAction<SessionUser | null>>;
  refreshSession: () => Promise<SessionUser | null>;
}

const SessionContext = createContext<SessionContextValue>({
  user: null,
  status: "loading",
  googleSignIn: false,
  setUser: () => {},
  refreshSession: async () => null,
});

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, updateUser] = useState<SessionUser | null>(null);
  const [status, setStatus] = useState<SessionContextValue["status"]>("loading");
  const [googleSignIn, setGoogleSignIn] = useState(false);
  const revision = useRef(0);
  const latestProbe = useRef(0);
  const setUser: SessionContextValue["setUser"] = useCallback((next) => {
    revision.current++;
    updateUser(next);
    setStatus("ready");
  }, []);

  const refreshSession = useCallback(async (signal?: AbortSignal): Promise<SessionUser | null> => {
    const request = ++revision.current;
    latestProbe.current = request;
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store", signal });
      if (!res.ok) throw new Error("Session request failed");
      const json = await res.json();
      const nextUser = (json?.data?.user as SessionUser | null) ?? null;
      if (signal?.aborted || request !== latestProbe.current) return null;
      setGoogleSignIn(json.data.googleSignIn === true);
      if (request === revision.current) {
        updateUser(nextUser);
        setStatus("ready");
      }
      return nextUser;
    } catch {
      if (!signal?.aborted && request === revision.current) setStatus("error");
      return null;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refreshSession(controller.signal);
    return () => controller.abort();
  }, [refreshSession]);

  return (
    <SessionContext.Provider value={{ user, status, googleSignIn, setUser, refreshSession }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return useContext(SessionContext);
}
