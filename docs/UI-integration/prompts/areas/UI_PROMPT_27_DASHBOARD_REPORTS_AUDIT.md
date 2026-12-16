# UI prompt 27 — Dashboard, report viewer (18 reports), audit search and record trails

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Goal: the dashboard shows the API's tiles, donut, trend, activity and
approvals for the picked depot; one report viewer runs all 18 Repair reports; auditors search every Repair action and open a record's trail.
Order: area 16 of 16, the last one (it links into every area). See `UI_PROMPT_11_AREA_WIRING_INDEX.md`.
**Depends on:** prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules) (and prompts 02–10 through it). Links go to the pages of prompts 12–26.

Contract: `docs/UI-integration/openapi/repair-api.json` + `platform-api.json` (digests beside them). Gap rows: `gaps/01-dashboard.md`.
Owner decisions: `PHASE_C_DECISIONS.md` Part 2 "owner answers 2026-12-02" #17–#20 (they override the recommendations above them); prompt 04
row 9, prompt 05 rows 5–7, prompt 09 rows 4 and 12. Same rules as prompt 11 §2. If this prompt and the OpenAPI disagree, the OpenAPI wins.

## 1. Scope

### Pages to change

| Existing path | What changes |
|---|---|
| `src/app/dashboard/page.tsx` | All numbers from `GET /api/repair/dashboard/kpis`; period picker; equipment-type filter + donut (#17); survey and money tiles (#18); per-depot table under "All depots"; dev `?loading=1` etc. replaced by the real query states |
| `src/components/dashboard/kpi-card.tsx` | Takes a `href` (drill-down, #20) and an optional `onClick`; keeps its look |
| `src/components/dashboard/equipment-type-filter.tsx` | Chips from the API's category enum (DRY REEFER TANK FLAT OPEN_TOP BULK VENTILATED PLATFORM OTHER) instead of Tank / Dry / Reef / Gens / Chas (#15: no gensets, no chassis) |
| `src/components/dashboard/equipment-type-chart.tsx` | Donut from `byEquipmentCategory` (#17); hard-coded `dataSpec` removed |
| `src/components/dashboard/operations-trend-chart.tsx` | Last 7 depot days from two reports (§3.4); hard-coded `data` removed |
| `src/components/dashboard/recent-activity.tsx` | `GET /api/repair/dashboard/activity` for everyone (#19); "View all" fixed (§3.5) |
| `src/components/dashboard/pending-approvals.tsx` | Estimates waiting for this depot's approval (§3.6); the dead `/approvals` link removed |
| `src/lib/auth/nav.ts` | New NAV module "Reports" (`/reports`) and entry "Audit log" (`/audit`); route rows of §2 |

### Pages to add

| Route | What |
|---|---|
| `/reports` | Report library (#20): the 18 reports as cards, grouped |
| `/reports/[code]` | One generic viewer: form built from the report's `parameters`, table, downloads (#20). Prefilled from the URL query so tiles drill down |
| `/audit` | Audit search for auditors (`admin.audit.view`): filters, cursor paging, Excel export, record trail drawer; tab "Integrity" |

New files: `src/app/reports/page.tsx`, `src/app/reports/[code]/page.tsx`, `src/app/audit/page.tsx`, `src/components/reports/ReportForm.tsx`,
`src/components/reports/ReportTable.tsx`, `src/components/audit/AuditTimeline.tsx` (if an earlier area already built a record-trail
component, reuse it and make this the shared one), async repos `src/lib/repos/http/{dashboard,reports,audit}.ts`.

### Pages / features to drop
| What | Why |
|---|---|
| "Equipment in Yard" tile with Tank / Dry / Reefer split | Yard stock is TOS (G-M01-03). Replaced by "Damaged boxes in depot" + the donut's "boxes in depot" measure |
| "Surveys Passed / Flagged" | No pass / fail in the API: outcomes are DAMAGED / NO_DAMAGE / CLEANING_ONLY / other (#18 survey tile) |
| "฿ value" on active repairs | Money comes per currency in the money tile; never one baht sum (G-M01-05, #18) |
| Cleaning "Queue" split | API has one count (`openCleaningJobs`) (G-M01-06) |
| Approve / Reject buttons inside the dashboard widget | Approval needs the lines and the maker / checker rule: open the estimate (G-M01-12) |
| Links to `/activity`, `/approvals` | Pages do not exist (RESULT_01 console 404s) |
| Dev-only `?empty=1`, `?error=1`, `?loading=1`, `?filter-empty=1` gates | Real states now (G-M01-14); the mock toolbar injects failures |
| Any remaining `equipmentRepo` / `repairRepo` / `surveyRepo` / `cleaningRepo` reads on the dashboard | In-memory repos go (prompt 11 §2) |

## 2. Permissions and depot scope

| Route / part | Access |
|---|---|
| `/dashboard` tiles, donut, trend | `canAnywhere('repair.report.view')`. The route answers 403 for another depot: show "No report access for this depot" in the tile area, the rest of the page stays |
| Recent activity | `canAnywhere` of any of `repair.report.view`, `repair.case.view`, `repair.survey.view`, `repair.estimate.view`, `repair.work_order.view` (the route accepts any one; others get 403 → hide the panel) |
| Pending approvals | `can('repair.estimate.approve')` (hide the panel otherwise) |
| `/reports`, `/reports/[code]` | `canAnywhere('repair.report.view')` |
| `/audit` (all tabs) | `platformCan('admin.audit.view')` — a Platform code from `/auth/me` `permissions`, not in `/repair/access`; tenant-wide |
| Record trails (`…/{id}/audit`) | the record's view permission at its depot (`can('repair.case.view')` for a case …) |

Depot: every dashboard and report call sends `branchId=<useDepot().branchId>` when one depot is picked (the client adds `X-Branch-Id` as
prompt 10 built it). With "All depots" no `branchId`: the API answers `total` (the caller's depots summed) and `depots[]` per depot. A
depot user sees only their depots in every answer: do not filter client-side.

Landing page after sign-in stays `/dashboard` when allowed, else the first NAV entry the user may open (prompt 10 step 5).

## 3. `/dashboard`

### 3.1 Data

`GET /api/repair/dashboard/kpis?branchId=&equipmentCategory=&from=&to=` → `DashboardDto {total: DepotKpiDto, depots: DepotKpiDto[], asOf,
equipmentCategory, byEquipmentCategory: EquipmentCategoryCountDto[], from, to, surveys: SurveyCountsDto, money: MoneyTileDto[]}`.
- `equipmentCategory` narrows every tile; `byEquipmentCategory` always holds every category (whatever the filter), so the donut never empties.
- `from` / `to` (`yyyy-MM-dd`, depot days) only move the survey and money tiles; default this month; at most one year, `to` ≥ `from` (else
  400 `errors.to`: show it under the period picker). Show "Period: {from} – {to}" from the answer, not from what was sent.
- 400 `errors.equipmentCategory` on an unknown category (cannot happen with the enum chips).
- Show "As of {asOf}" (depot time zone) and a Refresh button (`RefreshButton onRefetch`). No polling.

### 3.2 Tiles (`DepotKpiDto` = `total`, or the one depot) — each tile is a link (#20)

| Tile | Value · breakdown | Drill-down |
|---|---|---|
| Damaged boxes in depot | `dmBoxesInDepot` · "30 days +" `dmBoxes30dPlus` | `/reports/DAMAGED_STOCK` |
| Open cases | `openCases` · estimating `casesEstimating`, awaiting approval `casesAwaitingApproval`, ready `casesReadyForRepair`, in repair `casesInRepair`; today in / out `casesOpenedToday` / `casesCompletedToday` | `/repair` (board, prompt 12) |
| SLA breached | estimate `openEstimateSlaBreached` · repair `openRepairSlaBreached` (red when > 0) | `/repair?overdue=true` (cases list `overdue=true`) |
| Waiting on owner | `estimatesWaitingOwner` · "> 3 days" `estimatesWaitingOwner3d` | `/reports/APPROVAL_AGING` |
| Open work orders | `openWorkOrders` · overdue `overdueWorkOrders`, awaiting QC `workOrdersAwaitingQc` | `/reports/WIP` (overdue line → `/reports/WIP?flagged=true`) |
| Open cleaning jobs | `openCleaningJobs` | `/cleaning?open=true` |
| Open PTI jobs | `openPtiJobs` | `/pti` (prompt 17) |
| Charges not released | `unreleasedChargeLines` · held `heldChargeLines` | `/reports/UNRELEASED_CHARGES` (held line → `?flagged=true`) |
| Surveys (period, #18) | completed `surveys.completed` · damaged `damaged`, no damage `noDamage`, cleaning only `cleaningOnly`, other `other`; drafts now `drafts` | `/survey?from=&to=` (prompt 14 list filters) |
| Money (period, #18) | one row per `money[]` item: `currencyCode` — approved `estimatesApproved`, billed `billed`, invoiced `invoiced` (format by `currencyCode`; never add currencies) | `/reports/CHARGES_BY_CODE?from=&to=` |

A drill-down carries the dashboard's `branchId`, `from`, `to` in the query. Zero everywhere = the empty state "Nothing open at this depot"
(still show the tiles with 0). Loading: `KpiTileSkeleton` per tile.

### 3.3 Equipment type (#17)

- Filter chips: "All" + the categories present in `byEquipmentCategory` (labels: Dry, Reefer, Tank, Flat, Open top, Bulk, Ventilated, Platform,
  Other; `equipmentCategory: null` = "Unknown"). One chip at a time (the API takes one value); kept in the URL (`?category=`).
- Donut: measure switch "Boxes in depot" (`boxesInDepot`) / "Open cases" (`openCases`) / "Damaged" (`dmBoxesInDepot`). Clicking a slice sets
  the filter. The selected slice is highlighted.

### 3.4 Operations trend (last 7 depot days)

Two report calls with `format=json`, `branchId`, `from` = depot today − 6, `to` = depot today:
- `GET /api/repair/reports/CASE_ACTIVITY_DAILY` → rows by `columnDetails` keys `activityDate`, `eventType`, `eventCount`, `caseCount`.
  One series per `eventType` value found (sum `eventCount` per day across depots); the legend shows the value as sent (no hard-coded list:
  §9-3).
- `GET /api/repair/reports/CLEANING_DAILY` → `workDate`, `jobsCompleted` (sum per day over bays): series "Cleaning completed".
- Days are depot days (both reports use the depot's own day). Read cells by `columnDetails[i].key`, never by position. Missing days = 0.

### 3.5 Recent activity (#19, everyone)

- `GET /api/repair/dashboard/activity?branchId=&take=10` → `RecentActivityDto[] {activityId, occurredAt, branchId, action, entityType,
  entityId, entityRef, summary, actorName, parentType, parentId}`, newest first. Rows without a depot are shown to every depot (server rule).
- Row: time ago (tooltip = depot time), `summary`, `entityRef`, `actorName` (or "System"). Click → the record page by `entityType`
  (table §5.3); a type with no page → no link.
- "View all": `/audit` when `platformCan('admin.audit.view')`; otherwise a drawer with `take=100` (the API maximum).

### 3.6 Pending approvals

- `GET /api/repair/estimates?status=PENDING_INTERNAL&branchId=&sort=estimateDate&pageSize=5&includeTotal=true` → `EstimateDto`:
  `estimateNo` + rev `revisionNo`, `containerNo`, `ownerPartyCode`, `totalAmount` + `currencyCode`, `estimatorName`, `estimateDate`.
  Count in the header = `totalCount`.
- Click → the estimate page (prompt 12), where approve / reject runs with `rowVersion` and the maker / checker rule.
- "View all" → `/reports/APPROVAL_AGING?status=PENDING_INTERNAL` (rows carry `waitingSince`, `ageHours`, `ageBand`).
- Charge releases waiting for approval (A3) are on the Billing → Releases tab (prompt 20), not here.

### 3.7 Per-depot table ("All depots" only)

Below the tiles: one row per `depots[]` item, depot name from `useDepot().branches` by `branchId`, columns = the tile values of §3.2. Clicking a
row switches the header depot to it.

## 4. Report viewer (#20)

### 4.1 `/reports` — library

`GET /api/repair/reports` → `ReportInfo[] {code, title, description, period, filters[], parameters[]}`. Cards grouped (UI-only map by code):
Repair (CASE_BOARD, APPROVAL_AGING, DAMAGED_STOCK, REPEAT_DAMAGE, WIP, CASE_ACTIVITY_DAILY) · Estimates and margin (ESTIMATE_CUT_RATE,
ESTIMATE_CUT_RATE_BY_OWNER, WO_MARGIN, WO_MARGIN_BY_OWNER) · Billing (UNRELEASED_CHARGES, CHARGES_BY_CODE, VENDOR_BILL_AGING) · Services
(CLEANING_DAILY, PTI_DAILY, CERTIFICATE_EXPIRY) · Parts (STOCK_POSITION) · Integration (CONNECTOR_SLA). A code not in the map goes under
"Other". Card = title, description, "Period report" badge when `period`.

### 4.2 `/reports/[code]` — viewer

Form built from `parameters[]` `ReportParameterDto {key, type, required, label, options, default}` — like the TOS / Trucking report screens:

| `type` | Control |
|---|---|
| `date` | `DateField` (`yyyy-MM-dd`, depot day). `default` is a hint text ("first day of this month", "today"): show it as the placeholder, send nothing when empty (the server applies it) |
| `branch` | depot select from `useDepot().branches` (only the user's depots), default the header depot; empty = all the user's depots |
| `party` | customer picker: Platform `GET /api/master/parties?search=` (`PartySummaryResponse`); on 403 a free-text code field. Sent as `customerPartyCode` (the key the API lists) |
| `string` | text (`containerNo`: upper-case, no spaces; `status`: free text, the report's status column) |
| `enum` | select of `options`; the `format` parameter is not shown in the form (it is the download buttons) |
| `bool` | checkbox; label = `label` (e.g. "Only overdue") |
| `int` | number, `default` as the value (`days`: 90) |

- Prefill every control from the URL query (`?branchId=&from=&to=&flagged=true&customerPartyCode=&containerNo=&status=&days=`) and run at
  once when the URL has parameters (drill-down). "Run" writes the values back to the URL (shareable link).
- Run: `GET /api/repair/reports/{code}?format=json&…` → `ReportData {code, title, from, to, columns[], rows[][], truncated, message,
  columnDetails[]}`. Show `title` and the period `from – to` of the answer (or "As at now" when null).
- Table (`ReportTable.tsx`): headings = `columnDetails[i].depotLabel ?? (UI language Thai && labelTh ? labelTh : label)`; cells formatted
  by `columnDetails[i].type` (date, datetime, money with the row's currency cell when one exists, number, bool ✓ / –, text). Client-side
  sort and a row count; no server paging (one answer, at most 5,000 rows). `truncated` → banner with `message` ("Only the first 5,000 rows:
  narrow the filters").
- Downloads: Excel `format=xlsx`, PDF `format=pdf` (open in a new tab), CSV `format=csv`, same parameters; file name from
  `Content-Disposition`. A download is audited by the server (REPORT_EXPORTED): nothing to do in the UI.
- Errors: 400 → under the field (`errors.to` "A period of at most one year…", `errors.days`, `errors.format`); 403 "No report access for this
  depot"; 404 unknown code → not-found state.

## 5. Audit (`platformCan('admin.audit.view')`)

### 5.1 `/audit` — search

- Filters: `GET /api/repair/audit/activities/filters` → `AuditSearchFilters {modules[] {code, label}, actions[] {module, action, entityType,
  count}, sources[]}`.
- Search: `GET /api/repair/audit/activities?from=&to=&module=&userId=&source=&action=&entityType=&entityId=&ref=&q=&branchId=&pageSize=&after=`
  → `AuditSearchPage {items: AuditSearchItem[], pageSize, totalCount, nextCursor}`. `from` / `to` are ISO instants (`to` exclusive): convert
  the depot-day range picked by the user (start of `from` day, start of the day after `to`). `action` and `module` may be comma lists. Only
  `after` and `pageSize` are declared in the OpenAPI; the other filters are in the route summary (§9-1).
- **Cursor paging**, not `PagedResult`: first page without `after` (shows `totalCount`), "Load more" sends `after=nextCursor`; no page
  numbers; `pageSize` 50 (max 200). Changing a filter starts over. Do not use `DataTable serverPaging` / `usePaged` here.
- Columns: `at` (depot time), `actorName`, `source`, `action`, `entityType`, `ref`, `summary`, `reason`, `branchName`; expand row:
  `parentType` / `parentId`, `ipAddress`, `correlationId`.
- Filter controls: period (default last 7 days), action multi-select from `filters.actions` (label "ACTION · entityType (count)"), entity type,
  reference no. (`ref`), free text (`q`), depot, source. User: a picker from `GET /api/users?search=` only when `platformCan('admin.user.manage')`,
  else hidden.
- Export: `GET /api/repair/audit/activities/export?<same filters>` → `.xlsx` (up to 20,000 rows, Thai time).
- Row click → the record trail drawer (§5.2) when the entity type has a trail route, plus "Open record" (§5.3).

### 5.2 Record trail — shared `AuditTimeline`

`RepairAuditResponse {entityType, id, ref, entries[]}`; entry `AuditLogEntry {at, actorUserId, actorName, source, kind, action, summary,
reason, ref, changes[] {field, label, from, to}}`. Timeline newest first; each entry: time, actor, `summary`, `reason`, and a "from → to"
table of `changes` (`label` as the heading). Estimate line actions `ESTIMATE_LINE_ADDED` / `_CHANGED` / `_REMOVED` show their summary text
(prompt 09 row 12). Trail routes:

| `entityType` | Trail route | Record page |
|---|---|---|
| REPAIR_CASE | `GET /cases/{id}/audit` (with the records under it) | `/repair/{id}` |
| ESTIMATE | `GET /estimates/{id}/audit` | estimate page (prompt 12) |
| WORK_ORDER | `GET /work-orders/{id}/audit` | `/work-orders/{id}` |
| CLEANING_JOB | `GET /cleaning/jobs/{id}/audit` | `/cleaning/{id}` |
| PTI_JOB | `GET /pti/jobs/{id}/audit` | PTI page (prompt 17) |
| MODIFICATION | `GET /modifications/{id}/audit` | `/modification/{id}` |
| INCIDENT | `GET /incidents/{id}/audit` | `/emergency/{id}` |
| VENDOR_BILL | `GET /vendor-bills/{id}/audit` | vendor bill page (prompt 19) |
| VENDOR_RATE_CARD | `GET /vendor-rate-cards/{id}/audit` | `/tariff/vendor/…` (prompt 22) |
| PURCHASE_ORDER | `GET /parts/purchase-orders/{id}/audit` | prompt 19 |
| GOODS_RECEIPT | `GET /parts/receipts/{id}/audit` | prompt 19 |
| STOCK_DOCUMENT | `GET /parts/stock-documents/{id}/audit` | prompt 18 |
| CLIENT_DEPOT | `GET /setup/client-depots/{id}/audit` | `/settings?tab=client-depots` |

(paths drop `/api/repair`). Other entity types (REPORT, REPAIR_SETTING, APPROVAL_POLICY, NUMBER_SERIES, OWNER_PROFILE, CHARGE_RELEASE,
BILLABLE_ITEM …) show only the search row. Use the record page routes the earlier prompts built; if one is not built, link to its list.
Make `AuditTimeline` the one component every record page's History tab uses (swap any per-page copy built earlier).

### 5.3 Tab "Integrity" (same permission)

- `GET /api/repair/audit/integrity` → `AuditIntegrityStatus[]` (per module: `lastDigestAt`, `lastCheckAt`, `lastCheckOk`, `lastCheckMessage`,
  `retention[] {table, months}`, `monthsArchived`, `tenantFiles`, `tenantRows`).
- "Verify now": `POST /api/repair/audit/integrity/{module}/verify` → `AuditLedgerCheck {ok, message, checkedAt, fromRecent}` (409 → the
  server's text; `fromRecent` = "checked within the last 10 minutes").
- Archives: `GET /api/repair/audit/integrity/archives?module=&table=&month=` → `AuditArchiveFileItem[]`; download
  `GET …/archives/{module}/{archiveId}/file` (Parquet). Hint: "Open with DuckDB, Python or Power BI".

## 6. Mock

Add handlers (router / handlers / fixtures pattern of `src/lib/api/mock/`), answering the schema exactly:
- `/dashboard/kpis`: computed from the mock cases, estimates, work orders, cleaning, PTI, charges and visits so the tiles agree with the
  lists; `byEquipmentCategory` of every category present; `surveys` and `money` for the period (two currencies, THB and USD); 400 rules
  of §3.1; 403 for a depot outside the mock user's grants.
- `/dashboard/activity`: ≥ 30 rows over several entity types, `take` 1–100 (else 400 `errors.take`), depot rule of §3.5.
- `/reports`: all 18 codes with the real `parameters` shape — always `format` (enum json csv xlsx pdf, default json) and `branchId`
  (branch); `from` / `to` (date) on the period reports ESTIMATE_CUT_RATE, ESTIMATE_CUT_RATE_BY_OWNER, WO_MARGIN, WO_MARGIN_BY_OWNER,
  CHARGES_BY_CODE, REPEAT_DAMAGE, CLEANING_DAILY, PTI_DAILY, CASE_ACTIVITY_DAILY (and any other report with a date column);
  `customerPartyCode` (party) on all but CLEANING_DAILY, PTI_DAILY, CERTIFICATE_EXPIRY, CASE_ACTIVITY_DAILY, CONNECTOR_SLA,
  STOCK_POSITION; `status` (string) on CASE_BOARD, APPROVAL_AGING, DAMAGED_STOCK, ESTIMATE_CUT_RATE, CHARGES_BY_CODE, WIP,
  CASE_ACTIVITY_DAILY, CONNECTOR_SLA, VENDOR_BILL_AGING; `flagged` (bool) with the label "Only open cases" (CASE_BOARD), "Only past
  validity" (APPROVAL_AGING), "Only ready for repair" (DAMAGED_STOCK), "Only held only" (UNRELEASED_CHARGES), "Only overdue" (WIP), "Only
  below reorder point" (STOCK_POSITION), "Only past due" (VENDOR_BILL_AGING); `days` (int, default 90) on REPEAT_DAMAGE; `containerNo` where
  the report has a container column. Check the mock against one real `GET /reports` answer and correct it where they differ.
- `/reports/{code}` json (with `columnDetails`, one report > 5,000 rows → `truncated`), csv / xlsx / pdf as files with the right content
  type, 400 on a period over a year, 404 on an unknown code.
- `/audit/activities` (+ `filters`, `export`): ≥ 120 items so cursor paging shows; `nextCursor` opaque; `totalCount` only on the first page.
- The 13 trail routes of §5.2 (≥ 3 entries each, one with `changes`); integrity status, verify, archives, archive file.
- Access: mock `owner` holds `admin.audit.view`; `manager` does not (Audit hidden, `/audit` 403); `depotmgr` sees one depot in kpis /
  activity / reports; a mock user with only `repair.cleaning.view` gets 403 on `/dashboard/activity` (panel hidden).

## 7. Tests and acceptance

Tests:
1. Contract: every new mock answer conforms (`scripts/contract-check.ts`), including `ReportData.columnDetails`, `AuditSearchPage`.
2. Report form builder: each `type` → its control; `format` not in the form; `party` sends `customerPartyCode`; URL query ⇄ form round trip.
3. Heading resolution: `depotLabel` > Thai `labelTh` (UI Thai) > `label`; cell formatting by `type`.
4. Trend: rows read by `columnDetails` key, summed per day, missing days 0.
5. Money tile never sums across currencies (two currencies → two rows).
6. Audit cursor: "Load more" appends with `after`; changing a filter resets; `from` / `to` converted from depot days to ISO, `to` exclusive.
7. Entity type → trail route / record page map covers the 13 types; unknown type → no link.
8. Permissions per mock user: `owner` sees Dashboard, Reports, Audit; `manager` no Audit; `depotmgr` one depot only; `technician`
   (no report view) lands on its first allowed page and sees no Dashboard entry.

Acceptance, mock mode:
1. `owner`, "All depots": tiles show totals, per-depot table lists 2 depots; click a depot row → header depot switches, tiles change.
2. Click "Tank" chip → tiles narrow, donut unchanged with Tank highlighted. Switch donut measure → slices change.
3. Period picker: last month → survey + money tiles change, period label from the answer; pick 13 months → the `to` error.
4. Click "Open work orders · overdue" → `/reports/WIP?flagged=true&branchId=…` runs at once; Excel downloads; PDF opens in a new tab.
5. `/reports` → CHARGES_BY_CODE → pick a customer, run, "Run" link copied and reopened gives the same table. A depot label set in
   Settings → Labels (prompt 26) shows as the column heading.
6. Recent activity → click a case row → the case page. "View all" → `/audit`.
7. `/audit` → filter action `ESTIMATE_LINE_CHANGED` → Load more twice → open a row → trail drawer with "from → to"; Export → `.xlsx`.
   Integrity tab → Verify → result shown.
8. Dev toolbar "next call 403" on the dashboard → "No report access for this depot", activity still shows. "next call 500" → reference + copy.
9. `manager`: no Audit entry, `/audit` by URL → "no permission" state. `depotmgr`: only its depot in tiles and reports.

Real API (local Platform 5100 + Repair 5500, SCT-TEST tenant; logins as in prompt 01 / RESULT_01, ask the owner for the password; never a
real customer's login): steps 1–7 with the SCT-TEST owner; compare one tile with its list (open cases = case list `status=OPEN_ALL`
`totalCount` for the same depot); one depot-only user sees only that depot. Write "real API not checked" if the APIs do not run.

## 8. Out of scope / later

- Approving inside the dashboard (G-M01-12: open the estimate). Charge-release approvals on the dashboard (Billing tab, prompt 20).
- Report scheduling / e-mailing; saved report presets; server paging of report rows (the API returns one answer, ≤ 5,000 rows).
- Cross-module audit (TOS, Trucking, master data): the Platform `/api/audit/*` search is for the admin console, not this app.
- Survey pass / fail (#26: NO_DAMAGE + remarks), equipment gensets / chassis (#15).
- `GET /api/audit/auth-events` and `/api/audit/change-log` (Platform admin console).

## 9. Backend gaps found

1. **Audit search filters are not declared** in the OpenAPI: `GET /audit/activities` lists only `after`, `pageSize`;
   `/audit/activities/export` lists none. The server reads `from, to, module, userId, source, action, entityType, entityId, ref, q, branchId`
   from the query (route summary). The generated client cannot type them: build the query by hand, `// GAP 27-1`. Fix: declare them.
2. Pending approvals: `EstimateDto` has no "submitted / waiting since" time, and `APPROVAL_AGING` rows carry `estimateNo` but no
   `estimateId`. The widget therefore lists from `/estimates` (age from `estimateDate`) and the report link has no record ids. Fix: add
   `estimateId` to the APPROVAL_AGING view, or `submittedAt` to `EstimateDto`. `// GAP 27-2`.
3. `CASE_ACTIVITY_DAILY` `event_type` values are not listed anywhere in the contract (the `status` parameter is free text): the trend legend
   shows raw codes. Fix: `options` on that report's `status` parameter, or a documented value list.
4. `ReportParameterDto.default` for dates is a description ("first day of this month"), not a value: the form cannot prefill a date. Fix:
   send ISO values or a separate `defaultHint`.
5. `RecentActivityDto` has no `containerNo` (G-M01-10 wanted it beside the record ref).
