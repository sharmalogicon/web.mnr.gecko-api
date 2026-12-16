# UI prompt 11 — area wiring: index, order and shared rules (2026-12-16)

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). This is **Phase D, part 2**: wire every M&R area to the Repair API, one
prompt per area (12–27, this folder). Run this file first, then the area prompts **one at a time, in the order below**. Backend: platform
branch `release/azure-2026-12` (Repair batch 8 + shared batch 8 + D8 access per depot), local only, not deployed.

Same rules as prompts 01–10: work only in `src/`, `scripts/`, `package.json`, the lock file and `docs/UI-integration/openapi/`; follow
`CLAUDE.md`; **if a prompt and the OpenAPI disagree, the OpenAPI wins**; do not commit unless the owner says so.

## 1. Before the first area

1. **Prompts 02–10 are done.** Each leaves `docs/UI-integration/prompts/RESULT_<NN>_*.md`. If one is missing, run that prompt first —
   they bring the foundation up to the backend (typed enums, 409 / 422 codes, sorting, 204 deletes, download types, mock answers) and 10
   switches the permission seam on (`GET /api/repair/access`, `can` / `canTenantWide` / `canAnywhere` / `platformCan`). Their
   "for the page batches" tables are already folded into the area prompts below.
2. **Contract.** `docs/UI-integration/openapi/repair-api.json` and `platform-api.json` were refreshed on 2026-12-16 (Repair: D8 export, 381
   operations, 323 schemas; Platform: batch 8 export, 325 operations) and the digests regenerated. Run `npm run api:types` and fix what no
   longer compiles. (Prompt 10's step 1 copy is then a no-op.)
3. Baseline: `npx tsc --noEmit` clean, `npm test` green, `npm run build` with the mock variable `1` and `0`.

## 2. Rules every area follows

- **The API's model.** Case → estimate → work order. References are the API's numbers (CASE-…, EOR-…, WO-…), ids are guids. Statuses,
  priorities and decisions come from the generated enum types — never hand-written lists. Actions offered per status follow the API's
  state machine (the area prompt lists them); a refused one answers 422 `STATE` / `TRANSITION`.
- **Lists.** The 24 growing lists are `PagedResult` (`page`, `pageSize` ≤ 200, `includeTotal`): `DataTable` in `serverPaging` mode with
  `usePaged`; one-column server sort `sort=field` / `-field` (names in the operation summary). Small lists stay arrays.
- **Writes.** Send `rowVersion` on every update. 409 by `code`: `concurrency_conflict` → "Someone changed this" with Reload, keep what was
  typed; `duplicate`; the service's own codes. 400 → field errors under the field. 422 → the rule's text near the action.
- **Depot scope (D8).** Per-depot areas read and write the depot picked in the header (`useDepot()`, header `X-Branch-Id`). Another depot's
  record answers 404 → "Not found or not in your depots". A body `branchId` outside the caller's depots answers 403. Tenant-wide areas
  (setup, code / standard edits, technicians edit, vendor rate card edit, integration, client depots, owner profiles, material master edit,
  EDI replies) use `canTenantWide`.
- **Permissions.** Menus, pages and buttons ask the seam (`can…` helpers) — pages never read `permissions[]` themselves. Each area prompt
  names its codes.
- **Files.** PDFs / CSV / XLSX: content type from the contract, the server's file name, open PDFs in a new tab, download the rest.
- **Mock = API.** For every route an area starts to use, the mock (`src/lib/api/mock/`) answers with the same fields, enum values, codes
  and errors; `scripts/contract-check.ts` covers the new routes. A page must work in mock mode without a backend.
- **Drop what the owner dropped.** Each area prompt names features to remove (with the Phase C decision #). Remove the page, its menu entry,
  its route-table row and its in-memory repo calls — no dead links.
- **In-memory repos go.** When an area is wired, its `src/lib/repos/<area>.ts` in-memory repo is replaced by `src/lib/repos/http/<area>.ts`
  (async, typed from the schema), like `http/cases.ts` from prompt 01.
- **Backend gaps.** If a page needs something the contract does not have, do not fake it: hide the control, leave
  `// GAP <prompt>-<n>: <what>` and list it in the RESULT file. Each area prompt already lists the gaps known today.

## 3. Order

| # | File | Area | Notes |
|---|---|---|---|
| 12 | `UI_PROMPT_12_REPAIR_CASES_ESTIMATES.md` | Repair board, cases, notes, estimates, approvals, send | First: every other area links to cases |
| 13 | `UI_PROMPT_13_WORK_ORDERS_MY_TASKS.md` | Work orders, my tasks (tablet), technicians | New pages (decision #7) |
| 14 | `UI_PROMPT_14_SURVEY.md` | Surveys, damage marks, checklists, survey PDF | |
| 15 | `UI_PROMPT_15_EQUIPMENT_IN_DEPOT.md` | Units (read-only registry), history, tests, holds, intake visits, "In depot" | Replaces `/storage` (#8) |
| 16 | `UI_PROMPT_16_CLEANING.md` | Cleaning bays, jobs, steps, certificate | |
| 17 | `UI_PROMPT_17_PTI.md` | PTI: order, results grid (tablet), certificate | New screens (#40) |
| 18 | `UI_PROMPT_18_PARTS_STOCK.md` | Materials, stores / bins, stock ledger and documents, reorder | |
| 19 | `UI_PROMPT_19_PURCHASING_VENDOR_BILLS.md` | Purchase orders, receipts, vendor bills, exports | |
| 20 | `UI_PROMPT_20_BILLING.md` | To bill, releases, M&R invoices, credit notes, FX | |
| 21 | `UI_PROMPT_21_TARIFF_STANDARD_AND_CONTRACT.md` | Standard + contract tariffs, surcharges, discounts, simulator | Revenue routes (Platform contract) |
| 22 | `UI_PROMPT_22_VENDOR_RATE_CARDS.md` | Vendor rate cards | |
| 23 | `UI_PROMPT_23_OWNER_PROFILES.md` | Owner / lessor profiles | |
| 24 | `UI_PROMPT_24_MODIFICATIONS.md` | Modifications | |
| 25 | `UI_PROMPT_25_EMERGENCY_INCIDENTS.md` | Emergency incidents (mobile-first new) | |
| 26 | `UI_PROMPT_26_SETTINGS_USERS_INTEGRATION.md` | Settings, users and roles per depot, integration / EDI admin | |
| 27 | `UI_PROMPT_27_DASHBOARD_REPORTS_AUDIT.md` | Dashboard tiles, report viewer (18 reports), audit | Last: it links into every area |

One area per session run. An area may use another area's page only by link (e.g. "Open case"); if the target is not wired yet, the link
still goes to its route.

## 4. Done means (every area)

`npx tsc --noEmit`, `npm test` (incl. contract-check), `npm run lint` (new findings only), `npm run build` with the mock variable `1` and
`0` (no mock text in the `0` build). The area's acceptance steps in mock mode, then against the real API (local backend, SCT-TEST tenant).
Every page that opened before still opens. Write `docs/UI-integration/prompts/RESULT_<NN>_<AREA>.md`: what changed per page, the commands
with their output, the acceptance steps with pass / fail, the `GAP` marks left, and what was not checked.
