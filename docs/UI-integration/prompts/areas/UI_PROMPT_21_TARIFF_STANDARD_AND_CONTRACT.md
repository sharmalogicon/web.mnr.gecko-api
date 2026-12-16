# UI prompt 21 — Tariff: standard and contract tariffs, surcharges, discounts, contacts, simulator

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Goal: the M&R sell tariff screens read and write the Revenue tariff API
(PUBLIC = standard, CONTRACT = liner / lessor / customer) instead of the in-memory tariff repos.
Order: area prompt 21 of 12–27 (after 20 billing, before 22 vendor rate cards). Run prompt 11 (index) first.
**Depends on:** prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules) (`npm run api:types` on the 2026-12-16 contracts), prompts 02–10 done.

Contract: `docs/UI-integration/openapi/platform-api.json` (+ `platform-api.digest.md`, sections "Revenue — tariffs", "Revenue — container repair
tariff", "Revenue — audit"). Gap rows: `gaps/11-tariff.md` (written 2026-11-28; this prompt replaces its verdicts where they differ).
Owner decisions: `PHASE_C_DECISIONS.md` #10, #11, #12, #36, #37, #38 (Part 2 "owner answers 2026-12-02" win over the recommendations).

**Trap.** `/api/revenue/repair-tariffs` and `/repair-rate-cards` are **Fleet's** workshop tariff. Never call them. The M&R tariff is
`/api/revenue/tariffs` (header and flow, `moduleCode=REPAIR`) + `/api/revenue/container-repair-tariffs/*` (rates, surcharges, discounts,
contacts, copy, end, price check) + `/api/revenue/container-repair-surcharge-library`. `isVendorQuotation` / `kind=VENDOR` on a schedule is a
TRUCKING thing: ignore it (always send `false`). The M&R vendor cost card is prompt 22.

## 1. Scope

### Pages to change

| Path today | Becomes | Decision |
|---|---|---|
| `src/app/tariff/page.tsx` (hub) | Tiles: Standard tariffs, Contract tariffs, Vendor rate cards, Surcharge library, Price simulator, Price history. Counts = `totalCount` of the two schedule lists (`PageSize=1&IncludeTotal=true`) and of `GET /api/repair/vendor-rate-cards?pageSize=1&includeTotal=true`. Label "tariff versions". No "Quick clone" tile (copy is a row action). | #10 |
| `src/app/tariff/standard/page.tsx` | Paged list of PUBLIC versions. "New standard tariff" button. | #10 |
| `src/app/tariff/standard/[depot]/page.tsx` | **Rename folder to `[scheduleId]`.** Detail of one version: Overview, Rates, Surcharges, Contacts, Activity tabs; flow buttons. | #10, #36, #38 |
| `src/app/tariff/standard/[depot]/edit/page.tsx` | → `[scheduleId]/edit`. Header + rates editor (+ surcharges tab editor). | #36 |
| `src/app/tariff/contracts/*` (2-line redirects today) | **The one "Contract tariffs" list** (liners, lessors, customers): `page.tsx` list with party-kind filter, `new/page.tsx`, `[scheduleId]/page.tsx` (adds a Discounts tab and an "Owner rules" link), `[scheduleId]/edit/page.tsx`. Move the code of `liner/*` here. | #10 |
| `src/app/tariff/surcharges/page.tsx` | The tenant **surcharge library** (list, add, edit, remove). | #37 |
| `src/app/tariff/surcharges/new/page.tsx` | Delete; "Add" opens a dialog on the library page (same form component as the tariff's Surcharges tab). | #37 |
| `src/app/tariff/simulator/page.tsx` | Calls the price check; vendor cost from the lookup; in-house cost from labour cost rates. | #11, #38 |
| `src/app/tariff/history/page.tsx` | Tariff entries of the Platform audit search. | — |
| `src/components/tariff/ChargesTable.tsx`, `ChargeRowEditor.tsx` | Rate grid and rate editor in the API's shape (`rateKind`, bands). Vendor rows no longer use them (prompt 22 has its own). | — |
| `src/components/tariff/TariffDetailChrome.tsx`, `TariffCardFooter.tsx`, `TariffRowMenu.tsx`, `TariffStatusBadge.tsx`, `contract-status-badge.tsx`, `TariffActivityList.tsx` | Fed by `ScheduleResponse` / `MoneyAuditResponse`; badge from `lifecycle`. | — |
| `src/lib/auth/nav.ts` | Tariff menu: Overview, Standard, Contracts, Vendor rate cards, Surcharge library, Simulator, History. Drop Rate Cards, Customer Rates, Liner. Route rows by `[scheduleId]`. | #10 |

### Pages to drop (no redirect, no menu entry, no route-table row)

- `src/app/tariff/liner/**` (moved to `contracts`), `src/app/tariff/customer-rates/**`, `src/app/tariff/rate-cards/**` — #10.
- In-memory repos `src/lib/repos/tariff/{standard-tariff,liner-tariff,contracts,customer-rates,rate-cards,surcharges,history}.ts` → replaced by
  `src/lib/repos/http/tariffs.ts` (schedules, rates, surcharges, discounts, contacts, library, price check, audit). `vendor-tariff.ts` goes in prompt 22.
- Features dropped: storage free-days grid and "waive storage for empty DM" (#38; always send `waiveDamagedEmptyStorage: false`); SPOT (#38);
  "Annualized estimate" card (made-up number); free-text Created by / Approver inputs (server sets them); forwarder / shipper party boxes;
  tier filter Platinum / Gold; card-level order type / movement / payment term / bill-to / rebate defaults; Excel export / import (#38 Phase 2:
  hide every Export button of the tariff pages); "Un Approve" (replaced by Revise / End).

## 2. The schedule (both kinds)

### 2.1 Lists

`GET /api/revenue/tariffs` — Platform paging: `Page`, `PageSize` (≤ 200), `Search`, `IncludeTotal`; filters `moduleCode=REPAIR` (always),
`scheduleType=PUBLIC` or `CONTRACT`, `status=`, `partyCode=`. → `PagedResultOfScheduleResponse`. Server order: scope, number, version.
**No `sort`** on this list: keep the columns unsortable. No `branchId` or `lifecycle` filter (gap 21-1).

Columns (both lists): number `scheduleNo` v`versionNo`, `name`, depot (`branchId` → branch name from `useDepot().branches`; null =
"All depots"), `currencyCode`, `effectiveFrom`, until = `effectiveUntil ?? effectiveTo` (blank = open-ended), lifecycle badge, `rateCount`.
Contract list adds Party (`customerPartyCode` + name from `GET /api/master/parties?search=<code>`, cache per code) and Kind (below).

- **Standard** (`scheduleType=PUBLIC`): one row per version. A depot's PUBLIC beats the all-depots one at pricing (`scopeRank`); say so in the
  page hint. With a depot picked in the header, show that depot's rows and the all-depots rows first (client filter on the loaded page; a
  standard list is small — load it with `listAll`).
- **Contracts** (`scheduleType=CONTRACT`): filters Search (server), Status (server `status`), Party (server `partyCode`), **Party kind**
  (#10): LINER / LESSOR / OTHER from `GET /api/repair/owner-profiles` (one call, a plain array: map `ownerPartyCode` → `ownerKind`; tenant-wide
  profile wins over a depot one for the label); a party without a profile = "Customer". The API cannot filter by kind (gap 21-2): when a kind
  is picked, load every CONTRACT page (`listAll`, PageSize 200) and filter in the browser; without a kind, server paging as usual.
- Status filter values = stored `status`: DRAFT, PENDING, APPROVED, REJECTED, WITHDRAWN. Badge = `lifecycle`: DRAFT, PENDING, REJECTED,
  WITHDRAWN, SCHEDULED, ACTIVE, EXPIRED, SUPERSEDED. These strings are not enums in the Platform OpenAPI (gap 21-3): keep them in one
  file `src/lib/tariff/schedule-states.ts` marked `// GAP 21-3`.
- Row menu (`TariffRowMenu`): View; Edit when `isEditable`; Copy; Delete on DRAFT; Withdraw on DRAFT / PENDING; End on APPROVED.

### 2.2 Create (`/tariff/standard/new` — add this page — and `/tariff/contracts/new`)

`POST /api/revenue/tariffs` body `SaveScheduleRequest` → `201 ScheduleResponse`, then open `…/{scheduleId}/edit`.

| Field | Rule |
|---|---|
| `moduleCode` | `"REPAIR"` (fixed) |
| `scheduleType` | `"PUBLIC"` or `"CONTRACT"` (fixed by the page) |
| `scheduleNo` | **required** — upper-case letters, digits, `. _ / -`, ≤ 30 (`^[A-Z0-9][A-Z0-9._/-]{0,29}$`). Not numbered by the server (gap 21-4). Upper-case as typed |
| `name` | required, ≤ 200 |
| `branchId` | depot picker incl. "All depots" (= null). Offer only depots the user may manage (`depotOptions()`) |
| `customerPartyCode` | CONTRACT: required in the form (party search `GET /api/master/parties?search=`, owner profiles listed first). PUBLIC: never sent |
| `currencyCode` | required, 3 letters; default the depot profile `currencyCode` (`GET /api/repair/setup/depot-profiles`), else THB |
| `pricesIncludeTax` | checkbox, default false |
| `effectiveFrom`, `effectiveTo?` | dates (`yyyy-MM-dd`, the depot's day) |
| `remarks?` | ≤ 1000 |
| `waiveDamagedEmptyStorage` | `false`, not shown (#38) |
| `agentPartyCode`, `forwarderPartyCode`, `bookingRef`, `isVendorQuotation`, `termByBoxType`, `editMode` | not sent |

A contract in force for the same party and depot is allowed (versions, periods): show an information line, not a block.

### 2.3 Detail and flow

`GET /api/revenue/tariffs/{scheduleId}` → `ScheduleResponse`. 404 → not-found state (also when the id is not a REPAIR schedule).
Title `name`, badge `scheduleNo` v`versionNo`, lifecycle badge, depot, party (contract), currency, "prices incl. tax", effective from / until,
submitted at, approved at, `rejectionReason`, `remarks`, `rateCount`. Approver: `approvedBy` is a uuid only — show "Approved <date>" and no
name (gap 21-5). `useShellTitle(scheduleNo)`.

Status flow (stored `status`; every action body `DecisionRequest { rowVersion, reason? }`, reason ≤ 500):

```
DRAFT --submit--> PENDING --approve--> APPROVED (lifecycle SCHEDULED / ACTIVE / EXPIRED / SUPERSEDED)
  |                  |--reject (reason)--> REJECTED
  |--withdraw------->|--withdraw--> WITHDRAWN
  |--DELETE (204)
APPROVED --revise--> new DRAFT version (same number, versionNo + 1)       POST …/{id}/revise { rowVersion, effectiveFrom, effectiveTo?, name? } → 201
APPROVED --end-----> same version, effectiveTo brought forward             POST /container-repair-tariffs/{id}/end (below)
any      --copy----> new lineage, DRAFT v1, new number                     POST /container-repair-tariffs/{id}/copy (below)
```

| Button | Shown when | Call |
|---|---|---|
| Edit | `isEditable` | open `/edit` |
| Submit | DRAFT, `rateCount ≥ 1` | `POST /api/revenue/tariffs/{id}/submit` |
| Approve / Reject | PENDING and `platformCan('revenue.tariff.approve')` | `…/approve`, `…/reject` (reason dialog, required) |
| Withdraw | DRAFT or PENDING | `…/withdraw` (reason optional) |
| Delete | DRAFT | `DELETE /api/revenue/tariffs/{id}` → 204, back to the list |
| Revise | APPROVED | dialog: effective from (default tomorrow), to, name → open the new DRAFT's edit page |
| End | APPROVED | dialog below |
| Copy | always | dialog below |

**Maker ≠ approver.** The approve / reject call is refused for the user who made or submitted the version. Do not hide the button by a
client rule (no `createdBy` in `ScheduleResponse`, gap 21-5); show the server's message. After any action re-read the schedule.

**End (#38)** — `POST /api/revenue/container-repair-tariffs/{id}/end` `EndContainerRepairTariffRequest { rowVersion, effectiveTo, reason }`
(reason 5–500) → 200 `ScheduleResponse`. Date picker default today. The server refuses (400 on `effectiveTo`): before today, before
`effectiveFrom`, or not earlier than the current `effectiveTo` (an end is only brought forward). 409 when not APPROVED. Show the field message.

**Copy (#38)** — `POST /api/revenue/container-repair-tariffs/{id}/copy` `CopyContainerRepairTariffRequest { scheduleNo, effectiveFrom,
effectiveTo?, name?, scheduleType?, customerPartyCode? }` → 201 `ScheduleResponse` (new DRAFT v1 with rates, bands, surcharges, contacts, and a
contract's discounts; same depot, currency, tax basis). Dialog: new number (required, same pattern), name (default "<name> (copy)"), type
PUBLIC / CONTRACT (default the source's; no SPOT), party (CONTRACT only; default the source's; sending one with PUBLIC = 400), dates.
409 "Tariff '<no>' already exists" → show it under the number. Then open the copy's edit page.

### 2.4 Edit (`[scheduleId]/edit`) — DRAFT, or APPROVED in place (#36)

Open only when `isEditable`. An APPROVED version effective today or later is edited **in place** (`canEditInPlace`): every save then needs
`reason` (5–500, one "Reason for the change" box at the top of the page, required before Save) and the `rowVersion`. An older APPROVED
version is not editable: offer Revise. On an APPROVED version show a yellow banner "Live prices: changes apply from now; estimates already
priced keep their prices".

Save order, one button, stop at the first failure:

1. Header — `PUT /api/revenue/tariffs/{id}` the whole `SaveScheduleRequest` (§2.2) + `rowVersion` (+ `reason` when APPROVED).
2. Rates — `PUT /api/revenue/container-repair-tariffs/{id}/rates` `{ rates[], rowVersion, reason }` → `ContainerRepairRateDto[]`.
3. Surcharges — `PUT …/{id}/surcharges` `{ surcharges[], rowVersion, reason }`.
4. Discounts (CONTRACT only) — `PUT …/{id}/discounts` `{ discounts[], rowVersion, reason }`.

Each PUT replaces the whole list; the list order is the line order (server numbers 1..n). The rates / surcharges / discounts PUTs answer the
rows, **not** the schedule's new `rowVersion`: re-read `GET /api/revenue/tariffs/{id}` after each step and send that `rowVersion` to the next
(gap 21-6). Only send a step whose tab changed. 400 `errors["rates[3].repairCode"]` → mark row 4, field repair; `errors["rowVersion"]` → "Send
the tariff's rowVersion" (reload). 409 `concurrency_conflict` → Reload, keep the edits in the grid; other 409 (e.g. "would leave the approved
tariff not fit to price") → show title + detail.

### 2.5 Rates tab (`ChargesTable`, `ChargeRowEditor`)

`GET /api/revenue/container-repair-tariffs/{id}/rates` → `ContainerRepairRateDto[]` (plain array).
Grid: #, kind, charge (`chargeCode` + `chargeName`), component / repair / damage / location (code + `componentName`, `repairName`,
`damageName`, `damageLocationName`), trade + time band (LABOUR), category, size, UoM, hours, labour rate, material, service price, line total
(REPAIR = hours × rate + material; SERVICE = service price; read-only, computed on screen), "Bands" badge when `tiers.length > 0`, adjustable.
Amounts in the tariff `currencyCode`, never "THB" hard-coded.

Editor (`ContainerRepairRateInput`): pick `rateKind` first, then only that kind's fields.

| Kind | Required | Optional |
|---|---|---|
| REPAIR | `chargeCode`, `uomCode`, `componentCode`, `repairCode`, and hours or material or bands | `damageCode`, `damageLocationCode`, `labourRate` (override of the LABOUR row), `labourHours`, `materialPrice`, `tierBasis` + `tiers` |
| SERVICE | `chargeCode` (must be a REPAIR charge, 400 otherwise), `uomCode`, `servicePrice` or bands | `tierBasis` + `tiers` |
| LABOUR | `chargeCode`, `uomCode`, `tradeCode` (code list REPAIR_TRADE, 400 otherwise), `labourRate` | `timeBand` NORMAL / OT / HOLIDAY |

All kinds: `equipmentCategory` (DRY, REEFER, TANK, FLAT, OPEN_TOP, BULK, VENTILATED, PLATFORM, OTHER; empty = any), `sizeFt` (10, 20, 40,
45, 48, 53; empty = any), `description` ≤ 200, `isAdjustable`, `maxHours` (0–9999), `maxQty` (0–999999). Numbers ≥ 0.
**Bands** (one table): `tierBasis` LENGTH_CM / AREA_CM2 / QUANTITY + rows `{ fromValue, toValue?, labourHours?, materialPrice?, servicePrice? }`;
contiguous, only the last row open-ended. Drop the old "man hours slab", "material slab" and cost column.
Pickers: charge codes `GET /api/master/charge-codes?moduleCode=REPAIR&PageSize=200` (`chargeCode`, `descriptionEn`); UoM `GET /api/master/uoms`;
trades `GET /api/master/code-lists/REPAIR_TRADE`; CEDEX `GET /api/repair/standards/vocabulary` (components, repair, damage codes,
locations) and `GET /api/repair/standards/component-repairs?componentCode=&equipmentCategory=` (repairs offered for the component).
The enum strings above are not typed in the Platform OpenAPI (gap 21-3): keep them in `src/lib/tariff/rate-values.ts` marked `// GAP 21-3`.

### 2.6 Surcharges tab and surcharge library (#37)

Tariff: `GET / PUT /api/revenue/container-repair-tariffs/{id}/surcharges` (`ContainerRepairSurchargeDto[]`). Library: `GET
/api/revenue/container-repair-surcharge-library?activeOnly=` → `ContainerRepairSurchargeLibraryDto[] { containerRepairSurchargeLibraryId,
surcharge, rowVersion }`; `POST` `{ surcharge }` → 201; `PUT /{libraryId}` `{ surcharge, rowVersion }`; `DELETE /{libraryId}` (soft, answers
200 without a body; no rowVersion). A tariff keeps its **own copy**: changing or removing a library entry never changes a tariff.

Surcharge form (one component, used by the library dialog and the tariff tab):
`surchargeCode` (A–Z, 0–9, `_`, ≤ 30, once per tariff / library), `name` ≤ 100, `triggerCode` (PEAK_SEASON, HAZMAT, AFTER_HOURS, WEEKEND,
HOLIDAY, EMERGENCY, EXPRESS, MANUAL), `chargeCode` (charge-code picker), `calcMethod` PERCENT (`percentBase` LABOUR / MATERIAL / SERVICE /
TOTAL + `percentage` 0.0001–100) or FLAT (`flatPer` ESTIMATE / LINE + `flatAmount`), `minAmount` ≤ `maxAmount`, `equipmentCategory?`,
`sizeFt?`, `validFrom` / `validTo` (both required for PEAK_SEASON), `isActive`, `notes` ≤ 300. Group the list by trigger: Time (AFTER_HOURS,
WEEKEND, HOLIDAY, PEAK_SEASON), Service (EMERGENCY, EXPRESS, HAZMAT), Manual.

Tariff Surcharges tab: list; on edit, add / change / remove rows (saved with step 3 of §2.4) and **"Add from library"**: multi-select of
active library entries → `POST …/{id}/surcharges/from-library { libraryIds, rowVersion, reason }` → the tariff's new list (409 "The tariff
already has X" when a code is already there; same editable rules as §2.4). Save the grid first if it has unsaved changes.

**After-hours windows (#37)** are depot settings (`AFTER_HOURS_START`, `_END`, `_ON_SATURDAY`, `_ON_SUNDAY`, `_ON_HOLIDAYS`; edited in prompt
26 settings). On an AFTER_HOURS / WEEKEND / HOLIDAY surcharge show a hint with the depot's window: `GET /api/repair/setup/after-hours?branchId=`
→ `window` (text), "Set in Settings → Depot". Tenant-wide tariff ("All depots"): hint "the window of the depot doing the work".

### 2.7 Discounts tab — CONTRACT only (#37)

`GET / PUT /api/revenue/container-repair-tariffs/{id}/discounts` → `ContainerRepairDiscountDto[]`. A PUT on a PUBLIC tariff is 400
(`discounts`): hide the tab on standard tariffs. Fields: `discountCode` (A–Z 0–9 `_`, ≤ 30, once), `name` ≤ 100, `chargeCode` (picker
`GET /api/master/charge-codes?chargeKind=DISCOUNT`), `calcMethod` PERCENT (`percentBase` LABOUR / MATERIAL / SERVICE / TOTAL + `percentage`
0.0001–100) or AMOUNT (`amount` 0.01–999,999,999, per estimate), `maxAmount?`, `validFrom?` / `validTo?`, `isActive`, `notes` ≤ 300.
Hint: "Applied by the price check as a minus line per estimate; never below 0 net" (prompts 07 / 08).

### 2.8 Contacts tab (#37: sales person and contacts)

`GET / PUT /api/revenue/container-repair-tariffs/{id}/contacts` → `ScheduleContactDto[]`. Editable in **any status** (not prices): its own
Save on the tab, no reason, no rowVersion. Rows: `contactRole` SALES_PERSON / CUSTOMER / BILLING / OPERATIONS / OTHER, `name` (required,
≤ 200), `email?` ≤ 256, `phone?` ≤ 30, `userId?` (SALES_PERSON: pick a user from `GET /api/users`; fills name and e-mail), `notes?` ≤ 300.
Show the sales person's name on the list row and the detail header. Copy carries the contacts.

### 2.9 Activity tab and `/tariff/history`

Per version: `GET /api/revenue/tariffs/{id}/audit` → `MoneyAuditResponse.entries[]` (`at`, `actorName`, `action`, `summary`, `reason`,
`changes[] { label, from, to }`). Rate saves list each price ADDED / REMOVED / CHANGED. `/tariff/history`: `GET /api/audit/activities` with
`entityType=TARIFF` + `from`, `to`, `userId`, `q`, `after`, `pageSize` (cursor: "Load more", no total); action filter from
`GET /api/audit/activities/filters`; View opens the tariff by `entityId`. Export: `GET /api/audit/activities/export` (same filters, xlsx).
Only `after` / `pageSize` are declared in the OpenAPI and the page is untyped (gap 21-7): type the entry locally, marked `// GAP 21-7`.

## 3. Price simulator (`/tariff/simulator`) — #11 (B-03), #38

Sell: `POST /api/revenue/container-repair-tariffs/price-check` `ContainerRepairPriceRequest`:
`branchId` (required, header depot or a picker), `payerPartyCode` (party search; empty = standard only), `on` (date, default today),
`equipmentCategory` (required), `sizeFt?`, `lines[] { lineNo, componentCode, damageCode, repairCode, locationCode, lengthCm, widthCm,
quantity, serviceChargeCode?, tradeCode? }` (several lines; kind toggle per line: Repair = CEDEX keys + size for bands, Service = charge code),
`triggers[]` (surcharge triggers). Do not send `fxRates` or `rateCardScheduleNo`.
"Use the depot's clock" button: `GET /api/repair/setup/after-hours?branchId=&at=` → tick its `triggers` (AFTER_HOURS / WEEKEND / HOLIDAY).

Answer `ContainerRepairQuote`: header `scheduleNo`, `scheduleType`, `currencyCode`, `pricesIncludeTax`, `total`; per line `priced`,
`chargeCode`, `tier`, hours × rate, labour, material, service, `total`, `isAdjustable`, `maxHours`, `maxQty`, **`priceSource`** CONTRACT /
STANDARD and **`scheduleNo`** of the line (#11: a contract without a row falls back to the standard tariff line by line — show a "Standard"
mark and the schedule number), `unpricedCode` (NO_TARIFF, NO_CODES, NO_RATE, NOT_FOR_EQUIPMENT) + `unpricedReason` beside an unpriced line,
`tariffCurrencyCode` / `tariffFxRate` note when converted; `surcharges[]` (code, name, line or whole, amount); `discounts[]` (minus, red).
Remove the client-side resolver and the "fell back from Liner" text.

Cost (#38):
- Vendor: supplier search (`GET /api/master/parties?role=SUPPLIER&search=`); per line `GET /api/repair/vendor-rate-cards/lookup?vendorPartyCode=
  &branchId=&on=&lineKind=&equipmentCategory=&sizeFt=&componentCode=&damageCode=&repairCode=&serviceChargeCode=&quantity=` → first match:
  `unitCostForQuantity ?? unitCost`, × quantity, source `cardNo`. No match = "no vendor cost".
- In-house: `GET /api/repair/setup/labor-cost-rates?tradeCode=&branchId=&asOf=` → `costPerHour` × the sell line's `labourHours` (trade =
  the line's trade, else the depot's default trade if there is a single rate). Material cost unknown → say "labour only". If the route answers
  403 (setup is tenant-wide), hide the in-house option.
- Margin = sell − cost, % of sell; only when the currencies match, else "different currencies".

## 4. Permissions and depot scope

- Pages, reads, price check: `platformCan('revenue.tariff.view')` (held at any depot opens them read-only, prompt 10).
- Create, edit, copy, end, submit, withdraw, delete, contacts, library edits: `platformCan('revenue.tariff.manage')` **tenant-wide**.
- Approve / reject: `platformCan('revenue.tariff.approve')` tenant-wide. Seeded: REPAIR_ESTIMATOR view + manage, REPAIR_MANAGER view + manage +
  approve, REPAIR_SUPERVISOR view (gecko_identity 74, #12 / B-04).
- Owner-profile lookups (kind filter) need `repair.estimate.view`; on 403 hide the kind filter, not the list. Vendor lookup:
  `can('repair.vendor_rate.view')`.

## 5. Mock

Add to `src/lib/api/mock/` (handlers + fixtures), same shapes and errors as the API:
- Fixtures: 2 PUBLIC (one all-depots ACTIVE, one depot DRAFT), 4 CONTRACT (liner ACTIVE with a later SCHEDULED v2, lessor PENDING made by
  `manager`, customer EXPIRED, one DRAFT) with 8–15 rates each (all three kinds, one with LENGTH_CM bands), 3 surcharges, 2 discounts on the
  liner, contacts with a SALES_PERSON; library of 4 surcharges; owner profiles from prompt 23's fixtures (or 3 here: LINER, LESSOR, OTHER).
- Routes: every route of §2–§3 (list with `Page` / `PageSize` / `Search` / `status` / `partyCode`; get; create; header PUT; delete 204; submit /
  approve / reject / withdraw / revise; rates / surcharges / discounts / contacts GET + PUT; from-library; copy; end; library CRUD; audit;
  price-check with CONTRACT → STANDARD fallback per line and `unpricedCode`; after-hours).
- Rules: computed `lifecycle`; `isEditable` / `canEditInPlace`; reason 5–500 required in place; 400 `rowVersion` when missing on APPROVED;
  409 `concurrency_conflict` on a stale one; approve by the maker → the API's refusal; discounts on PUBLIC → 400; copy to an existing number →
  409; end rules of §2.3 → 400 on `effectiveTo`.
- `scripts/contract-check.ts` covers the new routes.

## 6. Tests, then acceptance checks

Tests (vitest): lifecycle badge per value; row-menu actions per status; edit save order and rowVersion hand-over (mock); 400 path mapping
`rates[i].field` → row i; band contiguity check; kind filter with and without a profile; simulator renders STANDARD mark, unpriced reason,
discount line; copy / end dialog validation.

**Mock mode** (`NEXT_PUBLIC_REPAIR_API_MOCK=1`, user `manager`, then `owner`):
1. Tariff hub shows six tiles with counts; Rate Cards / Customer Rates / Liner are gone from the menu; `/tariff/liner` is a 404 page.
2. Standard → New: number `STD-TEST-01`, All depots → lands on edit; add one REPAIR, one SERVICE, one LABOUR rate; Save → Submit.
3. As `owner`: Approve it. As `manager` (maker): Approve on the lessor contract made by `manager` → server message shown, nothing changes.
4. Open the ACTIVE liner contract → Edit → change one price without a reason → Save blocked; with a reason → saved, Activity shows CHANGED.
5. Surcharges tab → Add from library → pick 2 → listed; pick one again → 409 message.
6. Discounts tab on the contract: add 5 % TOTAL; the tab is absent on a standard tariff.
7. Contacts: add a sales person from the user list on an EXPIRED contract → saved (any status).
8. Copy the liner contract to another party with a new number → new DRAFT v1 with the same rows; copy to the same number → 409.
9. End the ACTIVE standard today → lifecycle becomes EXPIRED tomorrow; an end date after the current end → 400 under the date.
10. Contracts list: Kind = LESSOR shows only the lessor's contracts.
11. Simulator: liner payer, a repair the contract lacks → line marked "Standard" with the standard number; a code nobody prices → reason
    shown; tick AFTER_HOURS → surcharge listed; vendor cost and margin shown.

**Real API** (local backend, tenant SCT-TEST, a REPAIR_MANAGER and a REPAIR_ESTIMATOR user): steps 2–9 and 11. The estimator can make and
submit but gets the server's refusal on Approve; the manager approves. A REPAIR_SUPERVISOR sees the pages read-only (no Edit / New).
Write `RESULT_21_TARIFF_STANDARD_AND_CONTRACT.md` as prompt 11 §4 says.

## 7. Out of scope / later

Vendor rate cards (prompt 22). Owner profiles screen (prompt 23; this prompt only reads them for the kind filter and links "Owner rules"
on the contract detail to `/tariff/owners?party=<code>`). After-hours settings editor (prompt 26). Excel export / import of a REPAIR tariff
(#38 Phase 2). SPOT (#38: no). Client depot rate card (`/setup/client-depots`, contractor mode) — settings. Server-side sort of the tariff list.

## 8. Backend gaps found

| # | Gap | Effect in the UI |
|---|---|---|
| 21-1 | `GET /api/revenue/tariffs` has no `branchId` and no `lifecycle` filter (G-M11-13) | Depot / "live only" filters are client-side on the loaded page |
| 21-2 | No party-kind filter on the contract list (#10); kind lives on Repair owner profiles | Kind filter loads all contract pages, then filters |
| 21-3 | Platform tariff enums are plain strings in the OpenAPI (`scheduleType`, `status`, `lifecycle`, `rateKind`, `equipmentCategory`, `sizeFt`, `timeBand`, `tierBasis`, `triggerCode`, `calcMethod`, `percentBase`, `flatPer`, `contactRole`, discount `calcMethod`) | Hand-written lists in two files marked GAP 21-3 |
| 21-4 | `scheduleNo` must be typed for REPAIR (no number series) | Number field required on New and Copy |
| 21-5 | `ScheduleResponse` has no `createdBy(Name)`, `submittedBy(Name)`, `approvedByName` (G-M11-26) | No maker / approver names; maker ≠ approver left to the server |
| 21-6 | Rates / surcharges / discounts PUT and from-library return rows only, not the schedule's new `rowVersion` | Extra GET of the header between save steps |
| 21-7 | `/api/audit/activities` filters other than `after` / `pageSize` undeclared; response untyped | Local type for history entries |
| 21-8 | `/container-repair-tariffs/*` and the library document only 200 / 400 (no 404 / 409); library DELETE answers 200 untyped (not 204) and takes no `rowVersion` | Error handling typed by hand; mock copies the real codes |
| 21-9 | Price check takes no vendor or in-house cost; labour cost rates read may be tenant-wide only | Simulator joins three calls; in-house cost hidden on 403 |
