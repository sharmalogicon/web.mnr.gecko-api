import type { P } from "../types";
import { setSessionUser, sessionUser } from "./control";
import { BRANCHES, CASES, COMPANIES, MOCK_PASSWORD, UNITS, USERS, type MockUser } from "./fixtures";
import { noContent, ok, on, paged, param, problem, validation } from "./router";

/** The routes of the foundation task. Each batch adds its own file. */

const TOKEN_MINUTES = 15;
const tokens = new Map<string, { user: MockUser; expiresAt: number }>();
/** Passwords changed in this page's life. */
const passwords = new Map<string, string>();

export function userOfToken(token: string): MockUser | null {
  const held = tokens.get(token);
  return held && held.expiresAt > Date.now() ? held.user : null;
}

function signIn(user: MockUser) {
  const accessToken = `mock-${crypto.randomUUID()}`;
  const expiresAt = Date.now() + TOKEN_MINUTES * 60_000;
  tokens.set(accessToken, { user, expiresAt });
  setSessionUser(user.userName);
  const body: P<"LoginResponse"> = {
    accessToken,
    tokenType: "Bearer",
    expiresAt: new Date(expiresAt + 7 * 3600_000).toISOString().replace("Z", "+07:00"),
  };
  return ok(body);
}

const lower = (v: unknown) => String(v ?? "").trim().toLowerCase();
const byLogin = (email: unknown) => USERS.find((u) => [u.userName, u.me.email].includes(lower(email)));
const passwordOf = (u: MockUser) => passwords.get(u.userName) ?? MOCK_PASSWORD;

on("POST", "/auth/login", ({ body }) => {
    const user = byLogin(body.email);
    if (!user || body.password !== passwordOf(user)) return problem(401, "Invalid email, user name or password.");
    if (user.passwordExpired && !passwords.has(user.userName))
      return problem(403, "Your password has expired. Choose a new one.", { code: "password_change_required" });
    return signIn(user);
  }, { auth: false });

on("POST", "/auth/password/expired", ({ body }) => {
    const user = byLogin(body.email);
    if (!user || body.currentPassword !== passwordOf(user)) return problem(401, "Invalid email, user name or password.");
    const next = String(body.newPassword ?? "");
    if (next.length < 6 || next.length > 18 || next === body.currentPassword)
      return validation({ newPassword: ["Use 6 to 18 characters, different from the current password."] }, "WEAK_PASSWORD");
    if (next !== body.confirmPassword) return validation({ confirmPassword: ["The two passwords are not the same."] });
    passwords.set(user.userName, next);
    return signIn(user);
  }, { auth: false });

on("POST", "/auth/refresh", () => {
    const user = USERS.find((u) => u.userName === sessionUser());
    return user ? signIn(user) : problem(401, "The session has ended. Sign in again.");
  }, { auth: false });

on("POST", "/auth/logout", () => {
    setSessionUser(null);
    tokens.clear();
    return noContent();
  }, { auth: false });

on("GET", "/auth/me", ({ user }) => ok(user?.me));

on("GET", "/api/branches", (ctx) => {
  const search = lower(param(ctx, "search"));
  const inactive = ctx.query.get("includeInactive") === "true";
  const rows = BRANCHES.filter((b) => (inactive || b.isActive) && (!search || lower(b.branchCode + b.displayName).includes(search)));
  return ok(paged(rows, ctx));
});

on("GET", "/api/master/company", ({ query }) => {
  const branchId = query.get("branchId");
  if (!branchId) return validation({ branchId: ["branchId is required."] });
  const company = COMPANIES.get(branchId);
  return company ? ok(company) : problem(404, "Not Found");
});

on("GET", "/api/repair/cases", (ctx) => {
  const value = (name: string) => (ctx.query.get(name) ?? "").trim().toUpperCase();
  const [status, no, kind, branch] = [value("status"), value("containerNo"), value("caseKind"), lower(ctx.query.get("branchId"))];
  const overdue = ctx.query.get("overdue") === "true";
  return ok(
    paged(
      CASES.filter(
        (c) =>
          (!status || (status === "OPEN_ALL" ? c.closedAt === null : c.status === status)) &&
          (!no || c.containerNo.startsWith(no)) &&
          (!kind || c.caseKind === kind) &&
          (!branch || c.branchId === branch) &&
          (!overdue || c.isOverdue),
      ),
      ctx,
    ),
  );
});

on("GET", "/api/repair/units/by-container/{containerNo}", ({ params }) => {
  const unit = UNITS.find((u) => u.containerNo === params.containerNo.toUpperCase());
  return unit ? ok(unit) : problem(404, "Not Found");
});
