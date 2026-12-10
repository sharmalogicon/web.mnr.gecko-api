import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatMoney, normalizeContainerNo } from "@/lib/format";
import { isGuid } from "@/lib/shell-title";
import { depotOptions } from "./depot";
import { accessFor, allowed, isPublic, NAV, routeAllowed, ROUTES, rowFor, type Access } from "./nav";
import { safeNext } from "./next-path";
import { can, canAnywhere, platformCan } from "./permissions";
import { displayName, initials, roleLabel } from "./user-label";
import { BRANCHES, USERS } from "@/lib/api/mock/fixtures";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
const sources = walk("src")
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => ({ file: f.replace(/\\/g, "/"), text: readFileSync(f, "utf8") }));
const appRoutes = sources
  .filter((s) => /^src\/app\/.*page\.tsx$/.test(s.file))
  .map((s) => s.file.replace(/^src\/app/, "").replace(/\/page\.tsx$/, "") || "/");

const codesOf = (a: Access): string[] =>
  a === "everyone" ? [] : "any" in a ? a.any.flatMap(codesOf) : [Object.values(a)[0] as string];

describe("permission seam (off)", () => {
  it("answers true to every question", () => {
    expect([can("repair.case.view"), canAnywhere("repair.report.view"), platformCan("admin.user.manage")]).toEqual([true, true, true]);
  });

  it("shows every menu row and opens every route", () => {
    expect(NAV.flatMap((m) => m.children).every((c) => allowed(c.access))).toBe(true);
    expect(appRoutes.filter((r) => !routeAllowed(r))).toEqual([]);
  });

  it("only permissions.ts reads the switch", () => {
    expect(sources.filter((s) => s.text.includes("PERMISSIONS_ENABLED")).map((s) => s.file)).toEqual(["src/lib/auth/permissions.ts"]);
  });

  it("every app route is public or has a row of its own (detail and edit pages use their register's)", () => {
    const uncovered = appRoutes.filter((route) => {
      if (isPublic(route)) return false;
      const row = rowFor(route);
      if (!row || !accessFor(route)) return true;
      const rest = route.slice(row.path.length).split("/").filter(Boolean);
      // A static page directly under a register would open with the register's permission without anyone deciding so.
      return rest.length > 0 && !rest[0].startsWith("[");
    });
    expect(appRoutes.length).toBeGreaterThan(40);
    expect(uncovered).toEqual([]);
  });

  it("every row and menu link opens a page that exists", () => {
    expect(ROUTES.filter((r) => !appRoutes.includes(r.path)).map((r) => r.path)).toEqual([]);
  });

  it("a path in no row is closed", () => {
    expect(routeAllowed("/work-orders")).toBe(false);
    expect(routeAllowed("/repairs")).toBe(false);
  });

  it("longest row wins; details inherit; edit needs manage", () => {
    expect(accessFor("/repair/new")).toEqual({ can: "repair.case.manage" });
    expect(accessFor("/repair/abc")).toEqual({ can: "repair.case.view" });
    expect(accessFor("/equipment/x/edit")).toEqual({ can: "repair.unit.manage" });
    expect(accessFor("/tariff/vendor/x/edit")).toEqual({ can: "repair.vendor_rate.manage" });
    expect(accessFor("/tariff/liner/x/edit")).toEqual({ platformCan: "revenue.tariff.manage" });
    expect(accessFor("/settings/profile")).toBe("everyone");
  });

  it("uses only codes the prompt lists, each in the namespace of its check", () => {
    const codes = [...new Set(ROUTES.flatMap((r) => [...codesOf(r.access), ...(r.edit ? codesOf(r.edit) : [])]))];
    for (const code of codes) expect(code).toMatch(/^(repair\.[a-z_]+\.(view|manage)|revenue\.tariff\.(view|manage)|admin\.user\.manage)$/);
  });
});

describe("next=", () => {
  it.each(["//evil", "/\\evil", "https://evil", "javascript:alert(1)", "evil", "", null, "/\t/evil", "/\n/evil", "/.//evil", "/a/..//evil", "/login?next=/x", "/"])(
    "refuses %j",
    (next) => expect(safeNext(next)).toBe("/dashboard"),
  );
  it.each(["/repair", "/repair/CASE-1?tab=a&x=//y#z", "/tariff/liner/ONE/edit"])("keeps %s", (next) => expect(safeNext(next)).toBe(next));
});

describe("labels and formats", () => {
  it("never splits a Thai name", () => {
    const me = USERS[0].me;
    expect(displayName(me)).toBe(me.firstName);
    expect(initials(me)).toBe("เ");
    expect(initials({ ...me, firstName: "Anna", lastName: "Bell" })).toBe("AB");
    expect(initials({ ...me, firstName: null, lastName: null })).toBe("O");
  });

  it("role label", () => {
    expect(roleLabel("REPAIR_MANAGER@0001")).toBe("M&R Manager");
    expect(roleLabel("TENANT_OWNER")).toBe("Tenant Owner");
    expect(roleLabel(undefined)).toBe("");
  });

  it("depots: active ones only", () => {
    expect(depotOptions(BRANCHES).map((b) => b.branchCode)).toEqual(["LCB", "LKB"]);
  });

  it("times in the depot's zone, dates unmoved, money in its own currency", () => {
    expect(formatDateTime("2026-11-30T18:30:00Z", "Asia/Bangkok")).toBe("01 Dec 2026 01:30");
    expect(formatDate("2026-11-30", "America/New_York")).toBe("30 Nov 2026");
    expect(formatDate(null, "Asia/Bangkok")).toBe("—");
    expect([formatMoney(1234.5, "THB"), formatMoney(1234, "JPY"), formatMoney(1.5, null), formatMoney(null, "THB")]).toEqual(["1,234.50 THB", "1,234 JPY", "1.50", "—"]);
  });

  it("container search text and guids", () => {
    expect(normalizeContainerNo(" mocu 410000-0 ")).toBe("MOCU4100000");
    expect([isGuid("00000005-0000-4000-8000-000000000001"), isGuid("REP-2026-0042")]).toEqual([true, false]);
  });
});

describe("source rules", () => {
  const offenders = (test: (s: (typeof sources)[number]) => boolean) => sources.filter(test).map((s) => s.file);

  it("fetch( only in the API client", () => {
    expect(offenders((s) => /(?<![\w$])fetch\s*\(/.test(s.text))).toEqual(["src/lib/api/client.ts"]);
  });

  it("the mock is never imported statically from outside", () => {
    const mockImport = /(?:^|\n)\s*(?:import|export)\s(?!type\b)[^;]*?from\s*["'][^"']*\/mock(?:\/[^"']*)?["']|import\s*["'][^"']*\/mock\//;
    expect(mockImport.test(`import { a } from "./mock/adapter";`)).toBe(true);
    expect(offenders((s) => !s.file.startsWith("src/lib/api/mock/") && mockImport.test(s.text))).toEqual([]);
  });

  it("browser storage is touched only for preferences and the mock's user-name flag; no token goes there", () => {
    expect(offenders((s) => /\b(?:local|session)Storage\b/.test(s.text))).toEqual(["src/lib/api/mock/control.ts", "src/lib/preferences.ts"]);
    expect(offenders((s) => /(?:writePref|setItem|usePref|setSessionUser)\([^)]*token/i.test(s.text))).toEqual([]);
    expect(offenders((s) => /document\.cookie/.test(s.text))).toEqual([]);
  });

  it("no invented correlation ids, no JWT decoding, no /access call", () => {
    expect(offenders((s) => !s.file.includes("/schema/") && /placeholderCorrelationId|atob\(|["'`]\/api\/repair\/access/.test(s.text))).toEqual([]);
  });
});
