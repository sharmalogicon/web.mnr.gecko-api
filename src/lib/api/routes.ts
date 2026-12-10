/**
 * The Repair lists that answer PagedResult. Every other Repair list is a plain array. A test compares this
 * with the OpenAPI export, so a contract change fails instead of being guessed at run time.
 */
export const PAGED_ROUTES = [
  "/cases",
  "/estimates",
  "/work-orders",
  "/surveys",
  "/units",
  "/units/expiring",
  "/intake/visits",
  "/cleaning/jobs",
  "/pti/jobs",
  "/modifications",
  "/incidents",
  "/charges/items",
  "/charges/releases",
  "/parts/materials",
  "/parts/purchase-orders",
  "/parts/receipts",
  "/parts/stock",
  "/parts/stock/ledger",
  "/parts/stock-documents",
  "/vendor-bills",
  "/vendor-rate-cards",
  "/edi/inbound",
  "/integration/inbound",
  "/integration/outbound",
] as const;

export type ListPagedPath = (typeof PAGED_ROUTES)[number];

export function notPaged(path: string): string {
  if ((PAGED_ROUTES as readonly string[]).includes(path)) throw new Error(`${path} is paged: use listPaged.`);
  return path;
}
