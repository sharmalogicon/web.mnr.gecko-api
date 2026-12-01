/** API failures, parsed in one place: RFC 7807 problem+json. Only what the server sent is ever shown. */

export type FieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  readonly status: number;
  readonly title: string | null;
  readonly detail: string | null;
  readonly errors: FieldErrors;
  readonly code: string | null;
  /** 5xx only: the server's log reference. */
  readonly reference: string | null;
  /** Seconds, from Retry-After (429). */
  readonly retryAfter: number | null;

  constructor(init: {
    status: number;
    title?: string | null;
    detail?: string | null;
    errors?: FieldErrors;
    code?: string | null;
    reference?: string | null;
    retryAfter?: number | null;
  }) {
    super(init.title ?? init.detail ?? `Request failed (${init.status})`);
    this.name = "ApiError";
    this.status = init.status;
    this.title = init.title ?? null;
    this.detail = init.detail ?? null;
    this.errors = init.errors ?? {};
    this.code = init.code ?? null;
    this.reference = init.reference ?? null;
    this.retryAfter = init.retryAfter ?? null;
  }

  /** The request never got an answer. */
  get isOffline(): boolean {
    return this.status === 0 && this.code !== "aborted";
  }
  get isServerError(): boolean {
    return this.status >= 500;
  }
  /** Stale rowVersion. Decided by `code` only, never by the text of the title. Any other 409 is a rule's refusal. */
  get isConcurrency(): boolean {
    return this.status === 409 && this.code === "concurrency_conflict";
  }

  /** First message per field, keys in camelCase (`Lines[0].Qty` → `lines[0].qty`). */
  get fieldMap(): Record<string, string> {
    const map: Record<string, string> = {};
    for (const [key, messages] of Object.entries(this.errors)) {
      if (!messages?.[0]) continue;
      const path = key.replace(/^\$\./, "").replace(/(^|\.)([A-Z])/g, (_, dot: string, c: string) => dot + c.toLowerCase());
      map[path] = messages[0];
    }
    return map;
  }
}

export const offlineError = () => new ApiError({ status: 0, code: "offline" });

/** An ApiError from whatever a catch block was handed. */
export function problemOf(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof Error && err.name === "AbortError") return new ApiError({ status: 0, code: "aborted" });
  return new ApiError({ status: -1, title: "Something went wrong.", detail: err instanceof Error ? err.message : null });
}

export const isAbort = (err: unknown) => err instanceof ApiError && err.code === "aborted";

const text = (v: unknown) => (typeof v === "string" && v ? v : null);

/** Retry-After is seconds or an HTTP date. */
function retryAfterOf(value: string | null): number | null {
  if (!value) return null;
  const seconds = /^\d+$/.test(value) ? Number(value) : Math.ceil((Date.parse(value) - Date.now()) / 1000);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

function errorsOf(value: unknown): FieldErrors {
  const out: FieldErrors = {};
  if (value && typeof value === "object" && !Array.isArray(value))
    for (const [k, v] of Object.entries(value)) {
      const messages = (Array.isArray(v) ? v : [v]).filter((m): m is string => typeof m === "string");
      if (messages.length) out[k] = messages;
    }
  return out;
}

export async function toApiError(response: Response): Promise<ApiError> {
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(await response.text());
    if (parsed && typeof parsed === "object") body = parsed as Record<string, unknown>;
  } catch {
    // An empty or non-JSON body (a proxy error page): only the status is known.
  }
  return new ApiError({
    status: response.status,
    title: text(body.title),
    detail: text(body.detail),
    errors: errorsOf(body.errors),
    code: text(body.code),
    reference: response.status >= 500 ? text(body.reference) : null,
    retryAfter: retryAfterOf(response.headers.get("Retry-After")),
  });
}
