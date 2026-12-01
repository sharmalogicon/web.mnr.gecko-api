import { mockAllows } from "./access";
import { delayMs, takeFailure, type FailKind } from "./control";
import { userOfToken } from "./handlers";
import { match, problem, staleVersion, type MockResult } from "./router";

/**
 * The in-browser API (NEXT_PUBLIC_REPAIR_API_MOCK=1). It answers a real `Response`, below the client, so client,
 * session and error handling run the same code as against Gecko.Repair.Api. An unknown route answers 501.
 */

function sleep(ms: number, signal?: AbortSignal | null) {
  return new Promise<void>((resolve, reject) => {
    const abort = () => reject(new DOMException("Aborted", "AbortError"));
    if (signal?.aborted) return abort();
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      abort();
    });
  });
}

function injected(kind: FailKind): MockResult {
  switch (kind) {
    case "401":
      return problem(401, "Unauthorized");
    case "403":
      return problem(403, "Forbidden");
    case "409":
      return staleVersion();
    case "500":
      return problem(500, "An unexpected error occurred.", { code: "SERVER_ERROR", reference: "MOCK-500-REF" });
    case "offline":
      throw new TypeError("Failed to fetch");
  }
}

function parse(body: RequestInit["body"]): Record<string, unknown> {
  if (typeof body !== "string") return {};
  try {
    const value: unknown = JSON.parse(body);
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function answer(url: string, init: RequestInit): MockResult {
  const { pathname, searchParams } = new URL(url, "http://mock.local");
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);

  // Sign-in, refresh and sign-out are never failed by the toolbar, so the app stays usable.
  const failure = pathname.startsWith("/auth/") ? null : takeFailure();
  if (failure) return injected(failure);

  const found = match(method, pathname);
  if (!found) return problem(501, "Mock route missing", { detail: `${method} ${pathname}`, code: "mock_not_implemented" });

  const token = /^Bearer (.+)$/.exec(headers.get("Authorization") ?? "")?.[1];
  const user = token ? userOfToken(token) : null;
  if (found.route.auth) {
    if (!user) return problem(401, "Unauthorized");
    if (!mockAllows(user, found.route.path)) return problem(403, "Forbidden");
  }
  return found.route.handler({ params: found.params, query: searchParams, body: parse(init.body), user });
}

export async function mockFetch(url: string, init: RequestInit = {}): Promise<Response> {
  await sleep(delayMs(), init.signal);
  const result = answer(url, init);
  const headers = new Headers(result.headers);
  if (result.body === undefined) return new Response(null, { status: result.status, headers });
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify(result.body), { status: result.status, headers });
}
