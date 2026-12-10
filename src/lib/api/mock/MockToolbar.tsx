"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth/session";
import { FAIL_KINDS, getFailNext, getLatency, LATENCIES, setFailNext, setLatency, subscribe, type FailKind, type Latency } from "./control";
import { MOCK_PASSWORD, USERS } from "./fixtures";
import styles from "./MockToolbar.module.css";

/** Dev toolbar, mock mode only: switch user, latency, fail the next call. */
export function MockToolbar() {
  const router = useRouter();
  const { user, signIn, signOut } = useSession();
  const [open, setOpen] = useState(false);
  const latency = useSyncExternalStore(subscribe, getLatency, getLatency);
  const failNext = useSyncExternalStore(subscribe, getFailNext, getFailNext);

  const switchUser = async (userName: string) => {
    await signOut();
    const outcome = await signIn({ email: userName, password: MOCK_PASSWORD });
    // "expired" cannot sign in directly: its new-password step is on /login.
    if (!outcome.ok) router.replace("/login");
  };

  return (
    <div className={styles.root}>
      {open && (
        <div className={`gecko-card ${styles.panel}`}>
          <label className="gecko-field">
            <span className="gecko-field-label">User</span>
            <select className="gecko-select gecko-input-sm" value={user?.userName ?? ""} onChange={(e) => void switchUser(e.target.value)}>
              <option value="" disabled>
                (signed out)
              </option>
              {USERS.map((u) => (
                <option key={u.userName} value={u.userName}>
                  {u.userName}
                </option>
              ))}
            </select>
          </label>
          <label className="gecko-field">
            <span className="gecko-field-label">Latency</span>
            <select className="gecko-select gecko-input-sm" value={latency} onChange={(e) => setLatency(e.target.value as Latency)}>
              {LATENCIES.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label className="gecko-field">
            <span className="gecko-field-label">Next call answers</span>
            <select className="gecko-select gecko-input-sm" value={failNext ?? ""} onChange={(e) => setFailNext((e.target.value || null) as FailKind | null)}>
              <option value="">normally</option>
              {FAIL_KINDS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      <button type="button" className="gecko-btn gecko-btn-outline gecko-btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>
        Mock API{failNext ? ` · next ${failNext}` : ""}
      </button>
    </div>
  );
}
