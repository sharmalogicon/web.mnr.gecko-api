import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeError, splitFieldErrors } from "./error-ui";
import { ApiError } from "./problem";
import { hasNextPage, clampPage, clampPageSize, rangeLabel, wantsTotal, withTotal } from "./paging";

type Call = { url: string; method: string; headers: Headers; body: unknown };
type Answer = (call: Call) => Response | Promise<Response>;

const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
const empty = (status: number) => new Response(null, { status });
let tokenNo = 0;
const token = (minutes = 15) =>
  json(200, { accessToken: `t${++tokenNo}`, tokenType: "Bearer", expiresAt: new Date(Date.now() + minutes * 60_000).toISOString() });

let calls: Call[];
let answer: Answer;
let client: typeof import("./client");
const expired = vi.fn();

const to = (path: string) => calls.filter((c) => c.url.split("?")[0] === path);
const refreshes = () => to("/auth/refresh").length;
/** Refresh works; everything else is answered by `other`. */
const withSession = (other: Answer): Answer => (c) => (c.url === "/auth/refresh" ? token() : other(c));
// vi.resetModules() gives the client its own ApiError class: compare fields, not instances.
const failure = async (promise: Promise<unknown>): Promise<ApiError> => promise.then(() => expect.unreachable("it should fail"), (e: ApiError) => e);

beforeEach(async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 100 });
  tokenNo = 0;
  calls = [];
  expired.mockReset();
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const call = { url, method: init.method ?? "GET", headers: new Headers(init.headers), body: typeof init.body === "string" ? JSON.parse(init.body) : undefined };
    calls.push(call);
    return answer(call);
  });
  vi.stubEnv("NEXT_PUBLIC_REPAIR_API_MOCK", "0");
  vi.resetModules();
  client = await import("./client");
  client.setSessionExpiredHandler(expired);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("session in the client", () => {
  it("refreshes once for calls made together", async () => {
    answer = withSession(() => json(200, {}));
    await Promise.all([client.apiClient.get("/api/a"), client.apiClient.get("/api/b"), client.apiClient.get("/api/c")]);
    expect(refreshes()).toBe(1);
    expect(to("/api/a")[0].headers.get("Authorization")).toBe("Bearer t1");
  });

  it("refreshes before expiry", async () => {
    answer = withSession(() => json(200, {}));
    await client.apiClient.get("/api/a");
    vi.setSystemTime(Date.now() + 14 * 60_000 + 45_000);
    await client.apiClient.get("/api/a");
    expect(refreshes()).toBe(2);
  });

  it("a 401 is retried once, with the new token", async () => {
    answer = withSession((c) => (c.headers.get("Authorization") === "Bearer t1" ? empty(401) : json(200, { ok: true })));
    expect(await client.apiClient.get("/api/a")).toEqual({ ok: true });
    expect(to("/api/a")).toHaveLength(2);
    expect(expired).not.toHaveBeenCalled();
  });

  it("calls that meet a 401 together share one refresh", async () => {
    answer = withSession((c) => (c.headers.get("Authorization") === "Bearer t1" ? empty(401) : json(200, {})));
    await Promise.all([client.apiClient.get("/api/a"), client.apiClient.get("/api/b")]);
    expect(refreshes()).toBe(2);
  });

  it("a second 401 ends the session", async () => {
    answer = withSession(() => empty(401));
    expect((await failure(client.apiClient.get("/api/a"))).status).toBe(401);
    expect(to("/api/a")).toHaveLength(2);
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it("a refused refresh is tried once more before signing out", async () => {
    answer = (c) => (c.url === "/auth/refresh" ? (refreshes() === 1 ? empty(401) : token()) : json(200, {}));
    await client.apiClient.get("/api/a");
    expect(refreshes()).toBe(2);
    expect(expired).not.toHaveBeenCalled();
  });

  it("two refused refreshes end the session without sending the call", async () => {
    answer = () => empty(401);
    expect((await failure(client.apiClient.get("/api/a"))).status).toBe(401);
    expect(refreshes()).toBe(2);
    expect(to("/api/a")).toHaveLength(0);
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it.each([500, 503, 429])("a refresh answering %i is not a sign-out", async (status) => {
    answer = () => empty(status);
    expect((await failure(client.apiClient.get("/api/a"))).status).toBe(status);
    expect(refreshes()).toBe(1);
    expect(expired).not.toHaveBeenCalled();
  });

  it("an answer that arrives after sign-out is dropped", async () => {
    let release: (r: Response) => void = () => {};
    answer = withSession((c) => (c.url === "/api/a" ? new Promise<Response>((r) => (release = r)) : empty(204)));
    const pending = failure(client.apiClient.get("/api/a"));
    await vi.waitFor(() => expect(to("/api/a")).toHaveLength(1));
    await client.logout();
    release(json(200, { secret: 1 }));
    expect((await pending).code).toBe("aborted");
  });

  it("a refresh that finishes after sign-out does not bring the token back", async () => {
    let release: (r: Response) => void = () => {};
    answer = (c) => (c.url === "/auth/refresh" && refreshes() === 1 ? new Promise<Response>((r) => (release = r)) : empty(401));
    const pending = failure(client.refresh());
    await vi.waitFor(() => expect(refreshes()).toBe(1));
    await client.logout();
    release(token());
    expect((await pending).code).toBe("aborted");
    await failure(client.apiClient.get("/api/a"));
    expect(to("/api/a")).toHaveLength(0);
  });
});

describe("writes", () => {
  it("a POST is never re-sent after a network failure", async () => {
    answer = withSession(() => {
      throw new TypeError("Failed to fetch");
    });
    const error = await failure(client.apiClient.post("/api/repair/cases", {}));
    expect([error.status, error.isOffline]).toEqual([0, true]);
    expect(to("/api/repair/cases")).toHaveLength(1);
  });

  it("sends no Idempotency-Key, X-Branch-Id or If-Match", async () => {
    answer = withSession(() => json(200, {}));
    await client.apiClient.post("/api/repair/cases", { a: 1 }, { rowVersion: "AAA=" });
    const { headers } = to("/api/repair/cases")[0];
    for (const name of ["Idempotency-Key", "X-Branch-Id", "If-Match"]) expect(headers.has(name)).toBe(false);
  });

  it("rowVersion goes in the body of PUT / POST and in the query of DELETE", async () => {
    answer = withSession(() => empty(204));
    await client.apiClient.put("/api/a", { x: 1 }, { rowVersion: "A+/=" });
    await client.apiClient.post("/api/a", undefined, { rowVersion: "A+/=" });
    await client.apiClient.del("/api/a", { rowVersion: "A+/=" });
    expect(to("/api/a").map((c) => c.body)).toEqual([{ x: 1, rowVersion: "A+/=" }, { rowVersion: "A+/=" }, undefined]);
    expect(to("/api/a")[2].url).toBe("/api/a?rowVersion=A%2B%2F%3D");
  });

  it.each([204, 200])("a DELETE answering %i without a body succeeds", async (status) => {
    answer = withSession(() => empty(status));
    expect(await client.apiClient.del("/api/a")).toBeUndefined();
  });
});

describe("errors", () => {
  const fail = async (status: number, body: unknown, headers?: Record<string, string>) => {
    answer = withSession(() => json(status, body, headers));
    return failure(client.apiClient.get("/api/a"));
  };

  it("409 without code: a rule refused it, in the server's words", async () => {
    const d = describeError(await fail(409, { title: "Server title", detail: "Server detail" }));
    expect(d).toMatchObject({ title: "Server title", message: "Server detail", reload: false });
  });

  it("409 concurrency_conflict: changed by someone else, and Reload", async () => {
    expect(describeError(await fail(409, { title: "x", code: "concurrency_conflict" }))).toMatchObject({ title: "Changed by someone else", reload: true });
  });

  it.each(["duplicate", "OPEN_CASE_EXISTS"])("409 %s: the server's words, no Reload whatever the title says", async (code) => {
    const d = describeError(await fail(409, { title: "changed by someone else", detail: "d", code }));
    expect(d).toMatchObject({ title: "changed by someone else", message: "d", reload: false });
  });

  it("429: Retry-After", async () => {
    const error = await fail(429, { title: "Slow down" }, { "Retry-After": "17" });
    expect(error.retryAfter).toBe(17);
    expect(describeError(error).title).toContain("try again in 17 s");
  });

  it("403 keeps the session", async () => {
    expect(describeError(await fail(403, { title: "Forbidden" })).title).toBe("You do not have permission for this.");
    expect(expired).not.toHaveBeenCalled();
  });

  it("422 shows the title", async () => {
    expect(describeError(await fail(422, { title: "Not enough stock", code: "SHORT" })).title).toBe("Not enough stock");
  });

  it("5xx carries a reference, 4xx never", async () => {
    expect((await fail(500, { title: "x", reference: "REF-1" })).reference).toBe("REF-1");
    expect((await fail(400, { title: "x", reference: "REF-1" })).reference).toBeNull();
  });

  it("a non-JSON error page still has its status", async () => {
    answer = withSession(() => new Response("<html>", { status: 502 }));
    expect((await failure(client.apiClient.get("/api/a"))).status).toBe(502);
  });

  it("400: messages beside their fields, the rest above the form", async () => {
    const error = await fail(400, { errors: { "Lines[0].Qty": ["Too many"], partyCode: ["Unknown"] } });
    expect(splitFieldErrors(error, ["lines[0].qty"])).toEqual({ fields: { "lines[0].qty": "Too many" }, form: ["Unknown"] });
  });
});

describe("downloads", () => {
  it.each([
    [`attachment; filename="a b.pdf"`, "a b.pdf"],
    [`attachment; filename=x.csv; filename*=UTF-8''%E0%B8%81.csv`, "ก.csv"],
    [`attachment; filename="50%.csv"`, "50%.csv"],
    [null, "download"],
  ])("%s", (header, name) => expect(client.fileNameOf(header)).toBe(name));

  it("answers a blob with its name", async () => {
    answer = withSession(() => new Response("a,b", { headers: { "Content-Disposition": "attachment; filename=r.csv" } }));
    const file = await client.apiClient.download("/api/repair/reports/WIP", { query: { format: "csv" } });
    expect([file.filename, await file.blob.text()]).toEqual(["r.csv", "a,b"]);
  });
});

describe("paging helpers", () => {
  it("clamp", () => {
    expect([0, -3, "x", 2.9].map(clampPage)).toEqual([1, 1, 1, 2]);
    expect([undefined, 0, 1000, "20", "x"].map(clampPageSize)).toEqual([50, 1, 200, 20, 50]);
  });

  it("asks for the total on page 1 and keeps it", () => {
    expect([wantsTotal(1, 300), wantsTotal(2, undefined), wantsTotal(2, 300)]).toEqual([true, true, false]);
    const page2 = { items: [1], page: 2, pageSize: 50, totalCount: 101, hasMore: true };
    expect(withTotal(page2, false, 300).totalCount).toBe(300);
    expect(withTotal(page2, true, 300).totalCount).toBe(101);
  });

  it("hasMore wins over the total", () => {
    const p = { page: 2, pageSize: 50, totalCount: 100 };
    expect([hasNextPage({ ...p, hasMore: true }), hasNextPage({ ...p, hasMore: false }), hasNextPage(p)]).toEqual([true, false, false]);
    expect(hasNextPage({ page: 1, pageSize: 50, totalCount: 51, hasMore: false })).toBe(false);
  });

  it("range label", () => {
    expect(rangeLabel(2, 50, 22, 72)).toBe("Showing 51 to 72 of 72 results");
    expect(rangeLabel(1, 50, 0, 0)).toBe("No results");
    expect(rangeLabel(9, 50, 0, 72)).toBe("No rows on this page · 72 results");
  });
});
