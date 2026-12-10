"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as client from "@/lib/api/client";
import { fetchBranches, fetchMe } from "@/lib/api/foundation";
import { ApiError, isAbort, problemOf } from "@/lib/api/problem";
import { queryClient } from "@/lib/api/query-client";
import type { P } from "@/lib/api/types";
import { readPref, writePref } from "@/lib/preferences";
import { depotOptions, type Branch } from "./depot";

/**
 * Who is signed in. On mount: POST /auth/refresh (HttpOnly cookie) → GET /auth/me → `modules` must hold REPAIR →
 * GET /api/branches. "offline" is kept apart from "anonymous". Signing out in one tab signs out every tab.
 */

export type Me = P<"MeResponse">;
export type SessionStatus = "loading" | "authenticated" | "anonymous" | "offline" | "noModule";
export type SignInOutcome = { ok: true } | { ok: false; error: ApiError };

const REPAIR_MODULE = "REPAIR";
const CHANNEL = "gecko-mnr-auth";
const DEFAULT_TIME_ZONE = "Asia/Bangkok";
const depotPref = (userId: string) => `gecko.mnr.depot.${userId}`;

type State = {
  status: SessionStatus;
  user: Me | null;
  branches: Branch[];
  depotId: string | null;
  /** True after "Sign out": /login then opens without `next`. */
  signedOut: boolean;
};

interface SessionValue extends State {
  setDepot: (branchId: string | null) => void;
  signIn: (body: P<"LoginRequest">) => Promise<SignInOutcome>;
  signInWithNewPassword: (body: P<"ExpiredPasswordRequest">) => Promise<SignInOutcome>;
  signOut: () => Promise<void>;
  retry: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);
const EMPTY: State = { status: "loading", user: null, branches: [], depotId: null, signedOut: false };

async function loadSession(): Promise<State> {
  const user = await fetchMe();
  if (!user.modules.includes(REPAIR_MODULE)) return { ...EMPTY, status: "noModule", user };
  let branches: Branch[];
  try {
    branches = depotOptions(await fetchBranches());
  } catch (err) {
    // Without the right to list branches the user still works, without branch names.
    if (err instanceof ApiError && err.status === 403) return { ...EMPTY, status: "authenticated", user };
    throw err;
  }
  const stored = readPref(depotPref(user.userId));
  const depotId = branches.some((b) => b.branchId === stored) ? stored : null;
  if (stored && !depotId) writePref(depotPref(user.userId), null);
  return { ...EMPTY, status: "authenticated", user, branches, depotId };
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(EMPTY);
  const [attempt, setAttempt] = useState(0);
  const channel = useRef<BroadcastChannel | null>(null);
  /** Bumped on every sign-in / sign-out: a slower load of an earlier session is dropped. */
  const generation = useRef(0);

  const end = useCallback((signedOut: boolean) => {
    generation.current += 1;
    queryClient.clear();
    setState({ ...EMPTY, status: "anonymous", signedOut });
  }, []);

  useEffect(() => {
    const mine = ++generation.current;
    const apply = (next: State) => {
      if (mine === generation.current) setState(next);
    };
    (async () => {
      try {
        apply((await client.refresh()) ? await loadSession() : { ...EMPTY, status: "anonymous" });
      } catch (err) {
        if (isAbort(err)) return;
        apply({ ...EMPTY, status: problemOf(err).status === 401 ? "anonymous" : "offline" });
      }
    })();
  }, [attempt]);

  useEffect(() => {
    client.setSessionExpiredHandler(() => end(false));
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel(CHANNEL);
    channel.current = ch;
    ch.onmessage = (event: MessageEvent<unknown>) => {
      client.dropToken();
      if (event.data === "signed-out") end(true);
      else {
        queryClient.clear();
        setState(EMPTY);
        setAttempt((n) => n + 1);
      }
    };
    return () => ch.close();
  }, [end]);

  const enter = useCallback(async (call: () => Promise<void>): Promise<SignInOutcome> => {
    const mine = ++generation.current;
    try {
      await call();
      queryClient.clear();
      const next = await loadSession();
      if (mine === generation.current) {
        setState(next);
        channel.current?.postMessage("signed-in");
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: problemOf(err) };
    }
  }, []);

  const signIn = useCallback((body: P<"LoginRequest">) => enter(() => client.login(body)), [enter]);
  const signInWithNewPassword = useCallback(
    (body: P<"ExpiredPasswordRequest">) => enter(() => client.loginWithNewPassword(body)),
    [enter],
  );

  const signOut = useCallback(async () => {
    await client.logout();
    channel.current?.postMessage("signed-out");
    end(true);
  }, [end]);

  const retry = useCallback(() => {
    setState(EMPTY);
    setAttempt((n) => n + 1);
  }, []);

  const userId = state.user?.userId;
  const setDepot = useCallback(
    (branchId: string | null) => {
      if (userId) writePref(depotPref(userId), branchId);
      setState((s) => ({ ...s, depotId: branchId }));
    },
    [userId],
  );

  const value = useMemo<SessionValue>(
    () => ({ ...state, setDepot, signIn, signInWithNewPassword, signOut, retry }),
    [state, setDepot, signIn, signInWithNewPassword, signOut, retry],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside <SessionProvider>.");
  return value;
}

/** The depot picked in the top bar; `branchId` null = all depots. Put `branchId` in every query key. */
export function useDepot() {
  const { branches, depotId } = useSession();
  return useMemo(() => {
    const branch = branches.find((b) => b.branchId === depotId) ?? null;
    return { branchId: branch?.branchId ?? null, branch, branches, timeZone: branch?.timezone || DEFAULT_TIME_ZONE };
  }, [branches, depotId]);
}
