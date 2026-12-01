"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/ui/Icon";
import { StatusBadge } from "@/components/shared/status-badge";
import { describeError } from "@/lib/api/error-ui";
import { ApiError } from "@/lib/api/problem";
import { useDepot } from "@/lib/auth/session";
import { normalizeContainerNo } from "@/lib/format";
import { casesRepo, unitsRepo, type CaseDto, type UnitProfileDto } from "@/lib/repos/http/cases";
import styles from "./app-shell.module.css";

const MIN_LENGTH = 4;

/** One half of the result: refused (403) stays empty without spoiling the other half. */
async function allowEmpty<T>(call: Promise<T>, empty: T, ...statuses: number[]): Promise<T> {
  try {
    return await call;
  } catch (err) {
    if (err instanceof ApiError && statuses.includes(err.status)) return empty;
    throw err;
  }
}

/** Container-number search (owner decision 4). Any format is accepted (decision 15). */
export function ContainerSearch() {
  const { branchId } = useDepot();
  const [value, setValue] = useState("");
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, []);

  const enabled = open && term.length >= MIN_LENGTH;
  const unit = useQuery<UnitProfileDto | null, ApiError>({
    queryKey: ["search", "unit", term],
    enabled,
    queryFn: ({ signal }) => allowEmpty<UnitProfileDto | null>(unitsRepo.byContainer(term, signal), null, 403, 404),
  });
  const cases = useQuery<CaseDto[], ApiError>({
    queryKey: ["search", "cases", term, branchId],
    enabled,
    queryFn: ({ signal }) =>
      allowEmpty(
        casesRepo.list({ containerNo: term, pageSize: 10, branchId: branchId ?? undefined }, signal).then((r) => r.items),
        [],
        403,
      ),
  });

  const search = () => {
    setTerm(normalizeContainerNo(value));
    setOpen(true);
  };
  const error = unit.error ?? cases.error;
  const loading = unit.isFetching || cases.isFetching;
  const nothing = !loading && !error && !unit.data && !cases.data?.length;

  return (
    <div className={styles.search} ref={box}>
      <span className={styles.searchIcon}>
        <Icon name="search" size={16} />
      </span>
      <input
        ref={input}
        className={`gecko-input gecko-input-sm ${styles.searchInput}`}
        placeholder="Search container no."
        aria-label="Search container no."
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") search();
          if (e.key === "Escape") setOpen(false);
        }}
      />
      <kbd className={`gecko-kbd ${styles.searchKey}`}>Ctrl K</kbd>
      {open && (
        <div className={`gecko-dropdown-menu ${styles.results}`} role="status">
          {term.length < MIN_LENGTH ? (
            <div className={styles.hint}>Type at least {MIN_LENGTH} characters.</div>
          ) : (
            <>
              {/* LATER batch 02 / 04: the case and unit rows become links. */}
              {unit.data && (
                <>
                  <div className="gecko-dropdown-label">Unit</div>
                  <div className={styles.result}>
                    <span className="gecko-text-mono">{unit.data.containerNo}</span>
                    <span>{[unit.data.isoCode, unit.data.equipmentCategory].filter(Boolean).join(" · ")}</span>
                  </div>
                </>
              )}
              {!!cases.data?.length && (
                <>
                  <div className="gecko-dropdown-label">Cases</div>
                  {cases.data.map((c) => (
                    <div key={c.repairCaseId} className={styles.result}>
                      <span className="gecko-text-mono">{c.caseNo}</span>
                      <span className="gecko-text-mono">{c.containerNo}</span>
                      <StatusBadge recordType="case" status={c.status} />
                    </div>
                  ))}
                </>
              )}
              {loading && <div className={styles.hint}>Searching…</div>}
              {error && !loading && <div className={styles.hint}>{describeError(error).title}</div>}
              {nothing && <div className={styles.hint}>Nothing found for {term}.</div>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
