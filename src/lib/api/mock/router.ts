import { clampPage, clampPageSize } from "../paging";
import type { PagedResult } from "../types";
import type { MockUser } from "./fixtures";

export interface MockCtx {
  params: Record<string, string>;
  query: URLSearchParams;
  body: Record<string, unknown>;
  user: MockUser | null;
}

export interface MockResult {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

type Handler = (ctx: MockCtx) => MockResult;

export interface MockRoute {
  method: string;
  /** As the OpenAPI writes it: `/api/repair/units/by-container/{containerNo}`. */
  path: string;
  auth: boolean;
  handler: Handler;
  pattern: RegExp;
  keys: string[];
}

export const routes: MockRoute[] = [];

/** Registers a route; it needs a signed-in user unless `{ auth: false }`. */
export function on(method: string, path: string, handler: Handler, { auth = true } = {}) {
  const keys: string[] = [];
  const source = path.replace(/\{(\w+)\}/g, (_, key: string) => {
    keys.push(key);
    return "([^/]+)";
  });
  routes.push({ method, path, auth, handler, pattern: new RegExp(`^${source}$`), keys });
}

export function match(method: string, path: string): { route: MockRoute; params: Record<string, string> } | null {
  for (const route of routes) {
    const m = route.method === method ? route.pattern.exec(path) : null;
    if (m) return { route, params: Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}

export const ok = (body?: unknown, status = 200): MockResult => ({ status, body });
export const noContent = (): MockResult => ({ status: 204 });

export function problem(status: number, title: string, extra: { detail?: string; code?: string; errors?: Record<string, string[]>; reference?: string } = {}): MockResult {
  return {
    status,
    headers: { "Content-Type": "application/problem+json" },
    body: { type: `https://httpstatuses.io/${status}`, title, status, ...extra },
  };
}

export const validation = (errors: Record<string, string[]>, code?: string) =>
  problem(400, "One or more validation errors occurred.", { errors, ...(code ? { code } : {}) });

export const staleVersion = () =>
  problem(409, "The record was changed by someone else.", { detail: "Reload it and try again.", code: "concurrency_conflict" });

/** Missing rowVersion → 400 errors.rowVersion; stale → 409 concurrency_conflict; null = go on. */
export function versionProblem(current: string, sent: unknown): MockResult | null {
  if (typeof sent !== "string" || !sent) return validation({ rowVersion: ["rowVersion is required."] });
  return sent === current ? null : staleVersion();
}

/** Query value by its camelCase (Repair) or PascalCase (Platform) name. */
export const param = (ctx: MockCtx, name: string) => ctx.query.get(name) ?? ctx.query.get(name[0].toUpperCase() + name.slice(1));

/** The server's paging: clamp 1–200; with includeTotal=false the total is only a lower bound. */
export function paged<T>(rows: T[], ctx: MockCtx): PagedResult<T> {
  const page = clampPage(param(ctx, "page"));
  const pageSize = clampPageSize(param(ctx, "pageSize"));
  const start = (page - 1) * pageSize;
  const items = rows.slice(start, start + pageSize);
  const hasMore = rows.length > start + pageSize;
  const totalCount = param(ctx, "includeTotal") === "false" ? start + items.length + (hasMore ? 1 : 0) : rows.length;
  return { items, page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize), hasMore, nextCursor: null };
}
