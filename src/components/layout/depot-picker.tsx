"use client";

import { useDepot, useSession } from "@/lib/auth/session";
import styles from "./app-shell.module.css";

/** Top-bar depot choice; every depot-aware list refetches because `branchId` is in its query key. */
export function DepotPicker() {
  const { setDepot } = useSession();
  const { branchId, branches } = useDepot();
  return (
    <select
      className={`gecko-select gecko-input-sm ${styles.depot}`}
      aria-label="Depot"
      value={branchId ?? ""}
      onChange={(e) => setDepot(e.target.value || null)}
    >
      <option value="">All depots</option>
      {branches.map((b) => (
        <option key={b.branchId} value={b.branchId}>
          {b.branchCode} · {b.displayName}
        </option>
      ))}
    </select>
  );
}
