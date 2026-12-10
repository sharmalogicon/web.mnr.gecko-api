import { can, canAnywhere, platformCan } from "./permissions";

/**
 * Navigation tree and route table. Single source of truth for the sidebar, breadcrumbs, tab titles and the
 * route guard. A link is added only with the page it opens (decision 7: /work-orders, /my-tasks come with batch 02).
 */

export type Access = "everyone" | { can: string } | { canAnywhere: string } | { platformCan: string } | { any: readonly Access[] };

export function allowed(access: Access): boolean {
  if (access === "everyone") return true;
  if ("can" in access) return can(access.can);
  if ("canAnywhere" in access) return canAnywhere(access.canAnywhere);
  if ("platformCan" in access) return platformCan(access.platformCan);
  return access.any.some(allowed);
}

const repair = (code: string): Access => ({ can: `repair.${code}` });
const TARIFF_VIEW: Access = { platformCan: "revenue.tariff.view" };
const TARIFF_MANAGE: Access = { platformCan: "revenue.tariff.manage" };
const VENDOR_VIEW = repair("vendor_rate.view");
const VENDOR_MANAGE = repair("vendor_rate.manage");

export type NavChild = { id: string; label: string; path: string; access: Access };
export type NavModule = { id: string; icon: string; label: string; children: NavChild[] };

export const NAV: NavModule[] = [
  {
    id: "dashboard",
    icon: "home",
    label: "Dashboard",
    children: [{ id: "overview", label: "Overview", path: "/dashboard", access: { canAnywhere: "repair.report.view" } }],
  },
  {
    id: "equipment",
    icon: "database",
    label: "Master Data",
    children: [{ id: "all", label: "All Equipment", path: "/equipment", access: repair("unit.view") }],
  },
  {
    id: "tariff",
    icon: "tag",
    label: "Tariff",
    children: [
      { id: "overview", label: "Overview", path: "/tariff", access: { any: [TARIFF_VIEW, VENDOR_VIEW] } },
      { id: "rate-cards", label: "Rate Cards", path: "/tariff/rate-cards", access: TARIFF_VIEW },
      { id: "customer-rates", label: "Customer Rates", path: "/tariff/customer-rates", access: TARIFF_VIEW },
      { id: "contracts", label: "Contracts", path: "/tariff/contracts", access: TARIFF_VIEW },
      { id: "surcharges", label: "Surcharges", path: "/tariff/surcharges", access: TARIFF_VIEW },
      { id: "simulator", label: "Price Simulator", path: "/tariff/simulator", access: TARIFF_VIEW },
      { id: "history", label: "Price History", path: "/tariff/history", access: TARIFF_VIEW },
    ],
  },
  {
    id: "survey",
    icon: "search",
    label: "Survey / Inspection",
    children: [
      { id: "register", label: "Survey Register", path: "/survey", access: repair("survey.view") },
      { id: "new", label: "New Survey", path: "/survey/new", access: repair("survey.manage") },
    ],
  },
  {
    id: "cleaning",
    icon: "sparkles",
    label: "Cleaning",
    children: [
      { id: "register", label: "Cleaning Register", path: "/cleaning", access: repair("cleaning.view") },
      { id: "new", label: "New Cleaning", path: "/cleaning/new", access: repair("cleaning.manage") },
    ],
  },
  {
    id: "repair",
    icon: "tool",
    label: "Repair",
    children: [
      { id: "register", label: "Repair Register", path: "/repair", access: repair("case.view") },
      { id: "new", label: "New Repair", path: "/repair/new", access: repair("case.manage") },
    ],
  },
  {
    id: "storage",
    icon: "mapPin",
    label: "Storage",
    children: [{ id: "register", label: "Storage Register", path: "/storage", access: repair("intake.view") }],
  },
  {
    id: "emergency",
    icon: "warning",
    label: "Emergency",
    children: [{ id: "register", label: "Emergency Register", path: "/emergency", access: repair("incident.view") }],
  },
  {
    id: "modification",
    icon: "edit",
    label: "Modification",
    children: [
      { id: "register", label: "Modification Register", path: "/modification", access: repair("modification.view") },
      { id: "new", label: "New Modification", path: "/modification/new", access: repair("modification.manage") },
    ],
  },
  {
    id: "parts",
    icon: "packageOpen",
    label: "Parts & Inventory",
    children: [
      { id: "register", label: "Parts Catalogue", path: "/parts", access: repair("part.view") },
      { id: "new", label: "New Part", path: "/parts/new", access: repair("part.manage") },
    ],
  },
  {
    id: "billing",
    icon: "invoice",
    label: "Billing & Payments",
    children: [{ id: "register", label: "Billing Register", path: "/billing", access: repair("charge.view") }],
  },
];

/** A page and the record pages under it (`/repair` covers `/repair/[id]`). */
export type RouteRow = {
  path: string;
  access: Access;
  /** Access of the `/edit` pages under this row. */
  edit?: Access;
  /** Where a user without this permission lands instead of the "no permission" state. */
  fallback?: string;
};

const EDIT_ACCESS: Record<string, Access> = {
  "/equipment": repair("unit.manage"),
  "/tariff/customer-rates": TARIFF_MANAGE,
};

const EXTRA_ROUTES: RouteRow[] = [
  { path: "/equipment/new", access: repair("unit.manage") },
  { path: "/tariff/standard", access: TARIFF_VIEW, edit: TARIFF_MANAGE },
  { path: "/tariff/liner", access: TARIFF_VIEW, edit: TARIFF_MANAGE },
  { path: "/tariff/liner/new", access: TARIFF_MANAGE },
  { path: "/tariff/contracts/new", access: TARIFF_MANAGE },
  { path: "/tariff/customer-rates/new", access: TARIFF_MANAGE },
  { path: "/tariff/rate-cards/new", access: TARIFF_MANAGE },
  { path: "/tariff/surcharges/new", access: TARIFF_MANAGE },
  { path: "/tariff/vendor", access: VENDOR_VIEW, edit: VENDOR_MANAGE },
  { path: "/tariff/vendor/new", access: VENDOR_MANAGE },
  { path: "/settings/profile", access: "everyone" },
  { path: "/settings/language", access: "everyone" },
  { path: "/settings/display", access: "everyone" },
  { path: "/settings/notifications", access: "everyone" },
  { path: "/settings/company", access: "everyone" },
  { path: "/settings/users", access: { platformCan: "admin.user.manage" } },
  { path: "/settings/integrations", access: repair("integration.view") },
  { path: "/settings", access: repair("setup.manage"), fallback: "/settings/profile" },
];

export const ROUTES: RouteRow[] = [
  ...NAV.flatMap((m) => m.children.map((c): RouteRow => ({ path: c.path, access: c.access, edit: EDIT_ACCESS[c.path] }))),
  ...EXTRA_ROUTES,
];

export const PUBLIC_ROUTES = ["/", "/login", "/forgot-password"];
export const isPublic = (path: string) => PUBLIC_ROUTES.includes(path);

/** Longest matching row. */
export function rowFor(path: string): RouteRow | null {
  const matches = ROUTES.filter((r) => path === r.path || path.startsWith(`${r.path}/`));
  return matches.sort((a, b) => b.path.length - a.path.length)[0] ?? null;
}

/** The access a path needs; null = in no row (closed). An `/edit` page needs its area's manage permission. */
export function accessFor(path: string): Access | null {
  const row = rowFor(path);
  if (!row) return null;
  return path.endsWith("/edit") ? (row.edit ?? null) : row.access;
}

export function routeAllowed(path: string): boolean {
  if (isPublic(path)) return true;
  const access = accessFor(path);
  return access !== null && allowed(access);
}
