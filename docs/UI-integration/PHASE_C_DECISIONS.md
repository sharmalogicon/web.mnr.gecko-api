# Phase C — owner decisions for the M&R UI integration (prepared 2026-11-28)

Phase B found **621 rows** in 15 gap files (`gaps/`): 143 EXISTS · 298 RESHAPE · 75 MISSING · 66 UI-ONLY · 9 PHASE2 · 30 MISSING-SCREEN.
Spot-checked against the OpenAPI (modifications have no PUT; cases have no notes route; the tariff price-check exists; the M&R invoice has
no dueDate) — all as the agents said.

Each question below has a **recommendation**. Answer "agree" or give your answer per number. **Part 1 blocks Phase D** (foundation and the
first wiring batch); Part 2 can wait until that area's batch.

## Already decided / in progress
- Paging (G-M00-24, and the same finding in every group): **DONE 2026-11-30** (platform 8509112; server-side sort G-M00-25 not built) — 24 growing lists are `PagedResult` (page, pageSize ≤ 200,
  includeTotal); 31 small lists stay arrays.
- Screens follow the API model; prompts for the UI session; the mock answers like the API (2026-11-28).

## Part 1 — AGREED by the owner 2026-11-30 (all 16, as recommended)
| # | Question (gap) | Recommendation |
|---|---|---|
| 1 | Staff "forgot password" (G-M00-07): self-service reset for staff? | **No** for go-live: drop the page, show "Ask your administrator" (admin resets, as TOS). |
| 2 | Landing page `/` (G-M00-23) | Redirect: signed in → `/dashboard`, else `/login`. No marketing page. |
| 3 | Notifications bell (G-M00-19) | **Hide** for go-live (no inbox in the Notification module yet). |
| 4 | Global search (G-M00-18) | Container-number search only (cases / visits / units filters exist). A cross-record search later. |
| 5 | Repair board columns (02) | Five columns: Assessment (OPEN + ESTIMATING) · Quoted (AWAITING_APPROVAL) · Approved · In repair · Completed; closed cases behind a filter. |
| 6 | Severity vs priority (02) | Replace the UI's 4 severities with the API's NORMAL / URGENT / EXPRESS (they drive SLA due times). |
| 7 | Work orders (02) | Own pages: `/work-orders` (list, detail with labour / parts / sublets / QC) and `/my-tasks` for technicians (tablet). 26 API routes have no screen today. |
| 8 | Storage / yard map (05) | Replace with an **"In depot"** list (`/intake/visits`). Drop per-diem storage (the yard system bills it). No structured yard location for now. |
| 9 | Billing layout (10) | `/billing` tabs: To bill · Releases · To invoice · Invoices · Credit notes (CHARGE_EXPORT depots see the first two). Payments / overdue: **drop** for phase 1 (collected in the customer's ERP). |
| 10 | Tariff screens (11) | One **"Contract tariffs"** list (liners, lessors, customers: party-kind filter) + the **Standard tariff** (PUBLIC per depot / all depots) + **Vendor rate cards**. The UI's rate-cards and contracts pages merge into these. |
| 11 | Contract without a row for a repair (11) — **your business rule** | Lean: fall back to the PUBLIC tariff **line by line**, marked on the line (price source STANDARD) — what depots expect and what the UI promised. Today the API leaves it unpriced. Backend change M. |
| 12 | REPAIR-only tenants and tariff permissions (11, P4 OPEN) | Give the REPAIR roles `revenue.tariff.view / manage / approve` (identity script), else no tariff screen works for them. **Deferred 2026-11-30 with role-based access.** |
| 13 | Where master data is kept (12) | Shared masters (customers, suppliers, damage / repair codes) in the master-data admin; M&R pages only for Repair standards (`/standards/*`). |
| 14 | Roles page (12) | Assign the seeded REPAIR_* roles only for go-live; custom roles later. |
| 15 | Equipment scope (04) | Containers only: drop gensets and chassis. Check digit: **warn**, do not block (TOS accepts any format). |
| 16 | Who edits the container registry from M&R (04) | Master-data users only; M&R shows it read-only. |

## Part 2 — decide at that area's batch (recommendations)
| # | Area | Question | Recommendation |
|---|---|---|---|
| 17 | dashboard | Equipment-type donut / filter | Drop for go-live. |
| 18 | dashboard | Survey counts, money tile | Survey: drop (case pipeline is enough). Money: drop. |
| 19 | dashboard | Recent activity | Auditor-only (`/audit/activities`); hide for others. |
| 20 | dashboard | One generic report viewer for the 18 reports | Yes — one page, drill-down target of the tiles. |
| 21 | repair | Case notes ("Add Entry") | Add `POST/GET /cases/{id}/notes` like incidents (S). |
| 22 | repair | Overhead and fixed 25 % margin | Drop; show sell (estimate) vs cost (work order) only. |
| 23 | survey | Survey fee | Drop (surveys not billed). |
| 24 | survey | Previous cargo of a tank | Phase 2. |
| 25 | survey | PTI certificate | Move to the PTI job (server PDF). |
| 26 | survey | "Conditional" outcome | NO_DAMAGE + remarks is enough. |
| 27 | equipment | Per-box history route | Yes: one paged `/units/{id}/history` (M) instead of 5 calls. |
| 28 | cleaning | Duration / price on the new-job form; bay ETA | Add a standard-steps route (S); price preview later; show scheduled / started + step progress, no ETA. |
| 29 | cleaning | Photos; job sheet; bay set-up screen; CL → AV after certify | Photos: add owner type CLEANING_JOB (S). Job sheet: later. Bays under Settings. Condition: offer the change on certify (user confirms). |
| 30 | modification | Comments; priority; attachments; certificate; early cost | Notes like incidents (S); use the case priority; owner type MODIFICATION (S); certificate PDF later; no early cost. |
| 31 | emergency | Customer; report PDF; "Call for Backup"; photos; phone flow | Box owner shown from the visit; PDF later; notify the depot manager on CRITICAL (Notification); photos owner type INCIDENT (S); design `/emergency/new` mobile-first. |
| 32 | parts | Description; categories; usage figures | Add `description` (S); tenant code list MATERIAL_CATEGORY in master data; usage computed on the page from the ledger. |
| 33 | parts | Stores / bins / stock-document screens | Build with parts (opening stock needs them). |
| 34 | billing | E-mail invoice; dueDate; M&R invoice PDF; credit shown in Repair | PDF + dueDate now (liners refuse invoices without the auth no.); e-mail later; show "credited" on the billable item (S). |
| 35 | procurement | Menu; PO print / e-mail; billable-sources route; CSV target | Under Parts + a Vendor bills menu; "mark sent" for go-live; **approve** `GET /vendor-bills/billable` (needed); generic CSV. |
| 36 | tariff | Edit APPROVED REPAIR rows in place | Yes, effective ≥ today, like TOS tariffs. |
| 37 | tariff | Sales person / contacts; surcharge library; discounts; windows | Drop contacts (remarks); surcharges per tariff only; no discounts; after-hours windows as depot settings (later). |
| 38 | tariff | Copy contract; end an approved tariff; storage fields; SPOT; vendor bands; Excel; in-house cost; owner profile pins schedule | Copy route (S) + end action (S); drop storage fields; no SPOT; vendor bands later; Excel Phase 2; in-house cost from labour rates in the simulator; owner profile does not pin. |
| 39 | settings | Self-service profile; personal notifications; company edit; security; e-mail templates; API keys; client depots | `GET/PUT /auth/me/profile` (S); hide notifications; company read-only; drop security card; no templates; API keys by tenant admin (yes); client depots as a Settings tab. |
| 40 | PTI | Three screens; order from equipment / case; fault codes; PTI_CHARGE_CODE; pre-cool / ATP | Build the 3 screens (tablet results grid); "Order PTI" buttons too; free-text fault codes; add the PTI charge code for SCT / KORAKIT; pre-cool / ATP gaps accepted for go-live. |

## Backend changes from Part 1 (and found while writing the foundation prompt, 2026-11-30)
| # | From | Change | Size | Status |
|---|---|---|---|---|
| B-01 | foundation | A `code` on 409: `concurrency_conflict` (stale rowVersion) and `duplicate` (RepairSupport.SaveOrConflictAsync); none today | S | **BUILT 2026-12-01** (no DB script, OpenAPI unchanged): also the services' own codes moved from `detail` to `code`, and the shared exception handler sends the codes |
| B-02 | foundation | **Depot-only grants do not work.** 276 Repair registrations use `RequirePermission` (tenant-wide claim); 12 accept a branch grant (reports, dashboard, attachments, damage marks). A user given a REPAIR_* role at one depot gets 403 nearly everywhere, and the record lists are not limited to the caller's branches. Needs the branch door on the routes, `HasAt` per record, branch scoping of lists, tests | L | **DEFERRED** by the owner 2026-11-30: no role-based access now (`FUTURE_PERMISSIONS.md`) |
| B-03 | #11 | Contract without a row for a repair → PUBLIC line by line, price source STANDARD (Revenue rating, price-check, estimate line) | M | **BUILT 2026-12-01**: quote line `priceSource` CONTRACT / STANDARD + `scheduleNo`; estimate line `isStandardPrice`; same currency and tax basis only |
| B-04 | #12 | `revenue.tariff.view / manage / approve` for REPAIR roles (identity script). Today: view for REPAIR_MANAGER and REPAIR_ESTIMATOR. Maker and approver must be different users | S | **DEFERRED** by the owner 2026-11-30 (`FUTURE_PERMISSIONS.md`) |
| B-05 | #8 | `/intake/visits`: ownerPartyCode, conditionCode, hasHolds filters for "In depot" | S | **BUILT 2026-12-01**: `ownerPartyCode`, `conditionCode`, `hasHolds`. New OpenAPI: `gecko/agent-work/repair/repair-api.json`, to be copied here when the UI restarts |
| B-06 | G-M00-35 | Status / priority enums in the OpenAPI (Freight's SchemaEnumAttribute) | M | **BUILT 2026-12-01**: 246 enums, tested against the CHECK constraints; 422 documented |
| B-07 | G-M00-25 | `sort` on the paged lists | M | **BUILT 2026-12-01**: `sort=field` / `-field` (one field, Freight form, unknown = 400). New OpenAPI: `gecko/agent-work/repair/repair-api.json`, to be copied here when the UI restarts |
| B-08 | G-M00-32…34, -36, -37 | 204 on DELETE, file content types, documented 401 / 403 / 404 / 409 | M | **BUILT 2026-12-01**: Repair part; Data / Identity / Hosting parts open. New OpenAPI: `gecko/agent-work/repair/repair-api.json`, to be copied here when the UI restarts |

## After your answers
1. I write the confirmed decisions into the gap files (verdicts updated) and list the backend changes they create (each a batch item).
2. Phase D starts with the **foundation prompt** for the UI session (API client, login + guard + refresh, problem handling, async repos,
   mock = API shape), then area batches in this order: repair + work orders → survey → equipment / in-depot → cleaning / PTI → parts /
   procurement → billing → tariff → modification / emergency → settings / dashboard.

## Part 2 — owner answers 2026-12-02 (override the recommendations above)
| # | Answer |
|---|---|
| 17 | Build the equipment-type donut and filter. |
| 18 | Build survey counts and the money tile. |
| 19 | Recent activity: build, visible to all users. |
| 20 | One report viewer; report parameters like TOS / Trucking reports. |
| 21 | Case notes: agreed. |
| 22 | Overhead and margin: build; margin default 25 %, configurable. |
| 23 | Survey fee: build (surveys billed). |
| 24 | Previous cargo of a tank: phase 2. |
| 25–36 | Agreed as recommended. |
| 37 | Build contacts / sales person, surcharge library, discounts, after-hours windows. |
| 38 | Agreed (copy + end; rest later / dropped). |
| 39 | Agreed. |
| 40 | Build all; PTI / EMERGENCY charges use the global standard charge codes for now. |
| A1–A3, A7 | Build PHOTO_ANGLES_ENFORCED, PRICE_OVERRIDE and CHARGE_RELEASE approvals, labour overtime. |
