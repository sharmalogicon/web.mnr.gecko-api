import { ApiError, offlineError, problemOf, toApiError } from "./problem";
import { notPaged, type ListPagedPath } from "./routes";
import type { P, PagedResult } from "./types";

/**
 * THE ONLY MODULE THAT CALLS fetch.
 *
 * - Access token in memory only; the HttpOnly refresh cookie restores it after a reload. One shared refresh in
 *   flight; a 401 is retried once after it, a second 401 ends the session.
 * - Repair has no idempotency support: no key is sent, and nothing is re-sent after a network failure.
 * - No X-Branch-Id: a depot filter is the `branchId` query parameter.
 * - Writes send back the rowVersion they read: in the body of PUT / POST, as `?rowVersion=` on a DELETE.
 * - NEXT_PUBLIC_REPAIR_API_MOCK=1 sends every call to the in-browser mock, through a dynamic import, so
 *   the fixtures never ship in a real build.
 */

/** @contract none — client options */
export interface CallOptions {
  query?: Record<string, unknown>;
  signal?: AbortSignal;
}

/** @contract none — client options */
export interface WriteOptions extends CallOptions {
  rowVersion?: string;
}

interface AccessToken {
  token: string;
  expiresAt: number;
}

const EXPIRY_SKEW_MS = 30_000;
const REFRESH_RETRY_MS = 400;

let accessToken: AccessToken | null = null;
let refreshInFlight: Promise<AccessToken | null> | null = null;
/** Bumped by sign-in / sign-out: an answer to an older call or refresh is dropped. */
let epoch = 0;
let onSessionExpired: () => void = () => {};

export function setSessionExpiredHandler(fn: () => void) {
  onSessionExpired = fn;
}

// ─── Transport ───────────────────────────────────────────────────────────────

type Transport = (url: string, init: RequestInit) => Promise<Response>;

let mockTransport: Promise<Transport> | null = null;

function transport(): Promise<Transport> {
  if (process.env.NEXT_PUBLIC_REPAIR_API_MOCK === "1") {
    mockTransport ??= import("./mock/adapter").then((m) => m.mockFetch);
    return mockTransport;
  }
  return Promise.resolve((url, init) => fetch(url, init));
}

async function reach(url: string, init: RequestInit, token?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (typeof init.body === "string") headers.set("Content-Type", "application/json");
  if (!headers.has("Accept")) headers.set("Accept", "application/json, application/problem+json");
  try {
    const send = await transport();
    return await send(url, { ...init, headers, credentials: "same-origin" });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw problemOf(err);
    throw offlineError();
  }
}

// ─── Auth ────────────────────────────────────────────────────────────────────

function storeToken(payload: P<"LoginResponse">): AccessToken {
  accessToken = { token: payload.accessToken, expiresAt: new Date(payload.expiresAt).getTime() };
  return accessToken;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const abandoned = () => new ApiError({ status: 0, code: "aborted" });

async function refreshOnce(): Promise<P<"LoginResponse"> | null> {
  const response = await reach("/auth/refresh", { method: "POST" });
  if (response.ok) return (await response.json()) as P<"LoginResponse">;
  // Down or rate-limited is not "signed out".
  if (response.status >= 500 || response.status === 429) throw await toApiError(response);
  return null;
}

/** Swaps the refresh cookie for a token; null = signed out. Throws when the API cannot answer. */
export function refresh(): Promise<AccessToken | null> {
  if (refreshInFlight) return refreshInFlight;
  const started = epoch;
  const run = (async () => {
    let payload = await refreshOnce();
    if (!payload && started === epoch) {
      // Two tabs refreshing at once: one is refused. The other tab's new cookie is there a moment later.
      await wait(REFRESH_RETRY_MS);
      if (started === epoch) payload = await refreshOnce();
    }
    if (started !== epoch) throw abandoned();
    if (payload) return storeToken(payload);
    accessToken = null;
    return null;
  })();
  refreshInFlight = run;
  const done = () => {
    if (refreshInFlight === run) refreshInFlight = null;
  };
  run.then(done, done);
  return run;
}

/** Forgets the in-memory token (sign-out, or another tab changed who is signed in). */
export function dropToken() {
  epoch += 1;
  accessToken = null;
  refreshInFlight = null;
}

async function signInWith(path: string, body: unknown): Promise<void> {
  const response = await reach(path, { method: "POST", body: JSON.stringify(body) });
  if (!response.ok) throw await toApiError(response);
  const payload = (await response.json()) as P<"LoginResponse">;
  dropToken();
  storeToken(payload);
}

export const login = (body: P<"LoginRequest">) => signInWith("/auth/login", body);

/** Sign-in answered 403 password_change_required: set a new password and be signed in. */
export const loginWithNewPassword = (body: P<"ExpiredPasswordRequest">) => signInWith("/auth/password/expired", body);

export async function logout(): Promise<void> {
  dropToken();
  try {
    await reach("/auth/logout", { method: "POST" });
  } catch {
    // Offline: the token is forgotten anyway.
  }
}

// ─── Requests ────────────────────────────────────────────────────────────────

export function toQueryString(query?: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {}))
    for (const v of Array.isArray(value) ? value : [value])
      if (v !== undefined && v !== null && v !== "") search.append(key, String(v));
  const text = search.toString();
  return text ? `?${text}` : "";
}

async function execute(method: string, path: string, body?: unknown, o: WriteOptions & { accept?: string } = {}): Promise<Response> {
  const query = { ...o.query };
  let payload = body;
  if (o.rowVersion !== undefined) {
    if (method === "DELETE") query.rowVersion = o.rowVersion;
    else payload = { ...(body as object | undefined), rowVersion: o.rowVersion };
  }
  const init: RequestInit = {
    method,
    signal: o.signal,
    headers: o.accept ? { Accept: o.accept } : undefined,
    body: payload === undefined ? undefined : payload instanceof FormData ? payload : JSON.stringify(payload),
  };
  const url = path + toQueryString(query);
  const started = epoch;

  // Signed out, or someone else signed in, while this call waited: its answer belongs to nobody.
  const checkSession = () => {
    if (started !== epoch) throw abandoned();
  };
  const endSession = (): ApiError => {
    dropToken();
    onSessionExpired();
    return new ApiError({ status: 401 });
  };

  const valid = accessToken && accessToken.expiresAt - EXPIRY_SKEW_MS > Date.now() ? accessToken : null;
  const token = valid ?? (await refresh());
  checkSession();
  if (!token) throw endSession();

  let response = await reach(url, init, token.token);
  checkSession();
  if (response.status === 401) {
    // Another call may have refreshed while this one was on its way.
    const renewed = accessToken && accessToken.token !== token.token ? accessToken : await refresh();
    checkSession();
    if (!renewed) throw endSession();
    response = await reach(url, init, renewed.token);
    checkSession();
    if (response.status === 401) throw endSession();
  }
  if (!response.ok) throw await toApiError(response);
  return response;
}

/** Any 2xx is success; a body is optional (a DELETE may answer 200 or 204 without one). */
async function dataOf<T>(response: Response): Promise<T> {
  const text = response.status === 204 ? "" : await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** `filename*` (RFC 5987) wins over `filename`. */
export function fileNameOf(disposition: string | null): string {
  const extended = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(disposition ?? "");
  if (extended) {
    try {
      return decodeURIComponent(extended[1].trim().replace(/^"|"$/g, ""));
    } catch {
      // A malformed name: use the plain one.
    }
  }
  const plain = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(disposition ?? "");
  return (plain?.[1] ?? plain?.[2] ?? "").trim() || "download";
}

/** @contract none — a downloaded file */
export interface Download {
  blob: Blob;
  filename: string;
}

export const apiClient = {
  get: async <T>(path: string, o?: CallOptions) => dataOf<T>(await execute("GET", path, undefined, o)),
  post: async <T>(path: string, body?: unknown, o?: WriteOptions) => dataOf<T>(await execute("POST", path, body, o)),
  put: async <T>(path: string, body: unknown, o?: WriteOptions) => dataOf<T>(await execute("PUT", path, body, o)),
  del: async <T = void>(path: string, o?: WriteOptions) => dataOf<T>(await execute("DELETE", path, undefined, o)),

  download: async (path: string, o?: CallOptions): Promise<Download> => {
    const response = await execute("GET", path, undefined, { ...o, accept: "*/*" });
    return { blob: await response.blob(), filename: fileNameOf(response.headers.get("Content-Disposition")) };
  },
};

/** One of the 24 paged Repair lists (routes.ts). */
export const listPaged = <T>(path: ListPagedPath, query: Record<string, unknown> = {}, signal?: AbortSignal) =>
  apiClient.get<PagedResult<T>>(`/api/repair${path}`, { query, signal });

/** Every other Repair list: a plain array. A paged path throws (a programming error). */
export const listAll = <T>(path: string, query: Record<string, unknown> = {}, signal?: AbortSignal) =>
  apiClient.get<T[]>(`/api/repair${notPaged(path)}`, { query, signal });

/** Saves a downloaded file. */
export function saveBlob({ blob, filename }: Download) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
