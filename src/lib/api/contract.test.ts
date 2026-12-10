import { beforeEach, describe, expect, expectTypeOf, it } from "vitest";
import { checkHandWrittenTypes, conforms, conformsToRoute, pagedRepairRoutes } from "../../../scripts/contract-check";
import { mockFetch } from "./mock/adapter";
import { setFailNext, setLatency, setSessionUser } from "./mock/control";
import { BRANCHES, CASES, MOCK_PASSWORD, UNITS, USERS } from "./mock/fixtures";
import { routes, versionProblem, type MockResult } from "./mock/router";
import { listAll } from "./client";
import { PAGED_ROUTES } from "./routes";
import type { P, R } from "./types";

type Body = Record<string, unknown>;

async function call(method: string, url: string, token?: string, body?: Body) {
  const response = await mockFetch(url, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, type: response.headers.get("Content-Type"), body: (text ? JSON.parse(text) : undefined) as Body | undefined };
}

const signIn = async (email: string) => {
  const { body } = await call("POST", "/auth/login", undefined, { email, password: MOCK_PASSWORD });
  return String(body?.accessToken);
};

beforeEach(() => {
  setLatency("fast");
  setFailNext(null);
  setSessionUser(null);
});

describe("OpenAPI contract", () => {
  it("the 24 paged Repair lists are exactly those the contract pages", () => {
    expect([...PAGED_ROUTES].sort()).toEqual(pagedRepairRoutes().sort());
    expect(PAGED_ROUTES).toHaveLength(24);
  });

  it("a paged list cannot be read as a plain array", () => {
    expect(() => listAll("/cases")).toThrow(/paged/);
  });

  it("hand-written types match their schema", () => {
    const { checked, mismatches } = checkHandWrittenTypes();
    expect(mismatches).toEqual([]);
    expect(checked).toContain("PagedResult");
  });

  it("R<> / P<> narrow numbers only", () => {
    expectTypeOf<R<"UnitProfileDto">["tankCapacityL"]>().toEqualTypeOf<number | null>();
    expectTypeOf<R<"UnitProfileDto">["containerNo"]>().toEqualTypeOf<string>();
    expectTypeOf<R<"UnitProfileDto">["isoCode"]>().toEqualTypeOf<string | null>();
    expectTypeOf<P<"MeResponse">["modules"]>().toEqualTypeOf<string[]>();
    expectTypeOf<R<"ReportData">["rows"]>().toEqualTypeOf<unknown[][]>();
  });

  it("the checker itself finds defects", () => {
    expect(conforms("repair", "CaseDto", CASES[0])).toEqual([]);
    expect(conforms("repair", "CaseDto", { ...CASES[0], extra: 1 })).toEqual(["CaseDto.extra: not in the contract"]);
    expect(conforms("repair", "CaseDto", { ...CASES[0], status: null })[0]).toMatch(/status: null/);
    expect(conforms("repair", "CaseDto", { ...CASES[0], openedAt: "yesterday" })[0]).toMatch(/date-time/);
    expect(conforms("repair", "CaseDto", { ...CASES[0], caseNo: undefined })[0]).toMatch(/missing/);
  });
});

describe("mock = the API", () => {
  /** Every registered route, with every kind of answer it gives. */
  const scenarios: [method: string, path: string, url: string, body?: Body][] = [
    ["POST", "/auth/login", "/auth/login", { email: "owner", password: MOCK_PASSWORD }],
    ["POST", "/auth/login", "/auth/login", { email: "owner", password: "wrong" }],
    ["POST", "/auth/login", "/auth/login", { email: "expired", password: MOCK_PASSWORD }],
    ["POST", "/auth/password/expired", "/auth/password/expired", { email: "expired", currentPassword: MOCK_PASSWORD, newPassword: "x", confirmPassword: "x" }],
    ["POST", "/auth/password/expired", "/auth/password/expired", { email: "owner", currentPassword: MOCK_PASSWORD, newPassword: "Other#2026", confirmPassword: "no" }],
    ["POST", "/auth/refresh", "/auth/refresh"],
    ["GET", "/auth/me", "/auth/me"],
    ["GET", "/api/branches", "/api/branches"],
    ["GET", "/api/branches", "/api/branches?Page=2&PageSize=1&IncludeTotal=false"],
    ["GET", "/api/master/company", `/api/master/company?branchId=${BRANCHES[0].branchId}`],
    ["GET", "/api/master/company", `/api/master/company?branchId=${BRANCHES[2].branchId}`],
    ["GET", "/api/repair/cases", "/api/repair/cases?pageSize=200"],
    ["GET", "/api/repair/cases", "/api/repair/cases?includeTotal=false"],
    ["GET", "/api/repair/units/by-container/{containerNo}", `/api/repair/units/by-container/${UNITS[0].containerNo}`],
    ["GET", "/api/repair/units/by-container/{containerNo}", "/api/repair/units/by-container/NONE0000000"],
    ["POST", "/auth/logout", "/auth/logout"],
  ];

  it("has a scenario for every route", () => {
    const covered = new Set(scenarios.map(([m, p]) => `${m} ${p}`));
    expect(routes.map((r) => `${r.method} ${r.path}`).filter((r) => !covered.has(r))).toEqual([]);
  });

  it.each(scenarios)("%s %s (%s)", async (method, path, url, body) => {
    const token = await signIn("owner");
    const result = await call(method, url, token, body);
    expect(result.status).not.toBe(501);
    if (result.status >= 400) {
      expect(result.type).toBe("application/problem+json");
      // `code` is not declared on ProblemDetails yet (G-M00-30).
      const problem = { ...result.body };
      delete problem.code;
      expect(conforms("platform", problem.errors ? "HttpValidationProblemDetails" : "ProblemDetails", problem)).toEqual([]);
      return;
    }
    const verdict = conformsToRoute(method, path, result.status, result.body);
    if (verdict === "undocumented") throw new Error(`${method} ${path} answers an undocumented ${result.status}`);
    expect(verdict).toEqual([]);
  });

  it("new password: the export documents no 200 (G-M00-34); the answer is LoginResponse and the old password stops working", async () => {
    const change = { email: "expired", currentPassword: MOCK_PASSWORD, newPassword: "Fresh#2026", confirmPassword: "Fresh#2026" };
    const changed = await call("POST", "/auth/password/expired", undefined, change);
    expect(changed.status).toBe(200);
    expect(conforms("platform", "LoginResponse", changed.body)).toEqual([]);
    expect((await call("POST", "/auth/login", undefined, { email: "expired", password: MOCK_PASSWORD })).status).toBe(401);
    expect((await call("POST", "/auth/login", undefined, { email: "expired@depot.example", password: "Fresh#2026" })).status).toBe(200);
  });

  it("every fixture row conforms", () => {
    for (const c of CASES) expect(conforms("repair", "CaseDto", c)).toEqual([]);
    for (const u of UNITS) expect(conforms("repair", "UnitProfileDto", u)).toEqual([]);
    for (const u of USERS) expect(conforms("platform", "MeResponse", u.me)).toEqual([]);
    expect(CASES.length).toBeGreaterThanOrEqual(60);
    expect(new Set(CASES.map((c) => c.branchId)).size).toBeGreaterThanOrEqual(2);
  });

  it("an unknown route answers 501, never an empty list", async () => {
    expect((await call("GET", "/api/repair/surveys", await signIn("owner"))).status).toBe(501);
  });

  it("needs a Bearer token; refresh needs the session flag", async () => {
    expect((await call("GET", "/api/repair/cases")).status).toBe(401);
    expect((await call("GET", "/api/repair/cases", "made-up")).status).toBe(401);
    expect((await call("POST", "/auth/refresh")).status).toBe(401);
  });

  it("clamps paging to 1–200; includeTotal=false gives a lower bound with hasMore", async () => {
    const token = await signIn("owner");
    const get = async (query: string) => (await call("GET", `/api/repair/cases?${query}`, token)).body as unknown as R<"PagedResultOfCaseDto">;
    expect(await get("page=0&pageSize=9999")).toMatchObject({ page: 1, pageSize: 200, totalCount: 72, hasMore: false });
    expect((await get("pageSize=0")).pageSize).toBe(1);
    expect((await get("")).pageSize).toBe(50);
    expect(await get("page=2&pageSize=20&includeTotal=false")).toMatchObject({ totalCount: 41, hasMore: true });
  });

  it("filters cases by container prefix, depot and OPEN_ALL", async () => {
    const token = await signIn("owner");
    const get = async (query: string) => ((await call("GET", `/api/repair/cases?pageSize=200&${query}`, token)).body as unknown as R<"PagedResultOfCaseDto">).items;
    const prefix = CASES[0].containerNo.slice(0, 6);
    expect((await get(`containerNo=${prefix.toLowerCase()}`)).every((c) => c.containerNo.startsWith(prefix))).toBe(true);
    expect((await get(`branchId=${BRANCHES[1].branchId}`)).every((c) => c.branchId === BRANCHES[1].branchId)).toBe(true);
    expect((await get("status=OPEN_ALL")).every((c) => c.closedAt === null)).toBe(true);
  });

  it("rowVersion: missing → 400 errors.rowVersion, stale → 409 concurrency_conflict", () => {
    const body = (r: MockResult | null) => r?.body as Body;
    expect(body(versionProblem("A", undefined)).errors).toHaveProperty("rowVersion");
    const stale = versionProblem("A", "B");
    expect(stale?.status).toBe(409);
    expect(body(stale).code).toBe("concurrency_conflict");
    expect(versionProblem("A", "A")).toBeNull();
  });

  it("the toolbar fails exactly the next call", async () => {
    const token = await signIn("owner");
    setFailNext("409");
    expect((await call("GET", "/api/branches", token)).status).toBe(409);
    expect((await call("GET", "/api/branches", token)).status).toBe(200);
    setFailNext("offline");
    await expect(call("GET", "/api/branches", token)).rejects.toThrow("Failed to fetch");
  });

  it("the session flag is a user name, never a token", async () => {
    const stored = new Map<string, string>();
    const storage = { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v), removeItem: (k: string) => stored.delete(k) };
    Object.assign(globalThis, { sessionStorage: storage });
    try {
      const token = await signIn("manager");
      expect([...stored.values()]).toEqual(["manager"]);
      expect([...stored.values()]).not.toContain(token);
    } finally {
      Reflect.deleteProperty(globalThis, "sessionStorage");
    }
  });
});
