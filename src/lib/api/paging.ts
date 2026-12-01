import type { PagedResult } from "./types";

export const PAGE_SIZES = [20, 50, 100, 200] as const;
export const DEFAULT_PAGE_SIZE = 50;

/** The server's clamp: page ≥ 1, 1 ≤ pageSize ≤ 200, default 50. */
export const clampPage = (n: unknown) => Math.max(1, Math.trunc(Number(n ?? 1)) || 1);
export const clampPageSize = (n: unknown) => {
  const v = n === undefined || n === null || n === "" ? DEFAULT_PAGE_SIZE : Math.trunc(Number(n));
  return Number.isFinite(v) ? Math.min(200, Math.max(1, v)) : DEFAULT_PAGE_SIZE;
};

/** Ask for the total on page 1 (or while it is unknown); keep it after that. */
export const wantsTotal = (page: number, known: number | undefined) => page === 1 || known === undefined;

export const withTotal = <T>(result: PagedResult<T>, included: boolean, known: number | undefined): PagedResult<T> =>
  included || known === undefined ? result : { ...result, totalCount: known };

/** Is there a next page? `hasMore` when sent; the total only when it is not. */
export const hasNextPage = (p: { page: number; pageSize: number; totalCount: number; hasMore?: boolean }) =>
  p.hasMore ?? p.page * p.pageSize < p.totalCount;

export function rangeLabel(page: number, pageSize: number, shown: number, totalCount: number): string {
  if (shown === 0) return totalCount === 0 ? "No results" : `No rows on this page · ${totalCount} results`;
  const from = (page - 1) * pageSize + 1;
  const to = from + shown - 1;
  return `Showing ${from} to ${to} of ${Math.max(totalCount, to)} results`;
}
