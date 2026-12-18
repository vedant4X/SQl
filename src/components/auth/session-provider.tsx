"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { SessionUser } from "@/server/auth/session";

interface SessionContextValue {
  user: SessionUser | null;
  googleSignIn: boolean;
  setUser: React.Dispatch<React.SetStateAction<SessionUser | null>>;
  refreshSession: () => Promise<SessionUser | null>;
}

const SessionContext = createContext<SessionContextValue>({
  user: null,
  googleSignIn: false,
  setUser: () => {},
  refreshSession: async () => null,
});

export function SessionProvider({
  initialUser,
  googleSignIn,
  children,
}: {
  initialUser: SessionUser | null;
  googleSignIn: boolean;
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<SessionUser | null>(initialUser);

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  const refreshSession = useCallback(async (): Promise<SessionUser | null> => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return null;
      const json = await res.json();
      const nextUser = (json?.data?.user as SessionUser | null) ?? null;
      setUser(nextUser);
      return nextUser;
    } catch {
      return null;
    }
  }, []);

  return (
    <SessionContext.Provider value={{ user, googleSignIn, setUser, refreshSession }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return useContext(SessionContext);
}
