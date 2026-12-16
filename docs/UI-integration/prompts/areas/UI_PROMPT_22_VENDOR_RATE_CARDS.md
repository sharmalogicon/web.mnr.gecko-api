# UI prompt 22 — Tariff: vendor rate cards (sub-contractor cost)

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Goal: the vendor tariff pages become the Repair **vendor rate cards**
(what a sub-contractor charges the depot), read and written through `/api/repair/vendor-rate-cards`.
Order: area prompt 22 of 12–27 (after 21 standard / contract tariffs, before 23 owner profiles). Run prompt 11 (index) first.
**Depends on:** prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules), prompts 02–10 done, prompt 21 (shared tariff menu and hub).

Contract: `docs/UI-integration/openapi/repair-api.json` (+ `repair-api.digest.md`, section "Repair — vendor rate cards" and the audit route).
Gap rows: `gaps/11-tariff.md` G-M11-70 … G-M11-87 (2026-11-28; several are fixed since: paging, audit route, names, bands — this prompt wins).
Owner decisions: `PHASE_C_DECISIONS.md` #10 (vendor rate cards stay their own list), #38 (vendor bands "later" — **overtaken**: quantity bands
were built in Repair batch 8 item A9, prompt 09 row 10; build them), prompt 10 (access per depot).

**Not the Revenue flow.** A vendor card has its own statuses (DRAFT → PENDING_APPROVAL → APPROVED / CANCELLED), its own actions, a 422
`STATE` for a wrong state (Revenue uses 409), and cost fields — not sell prices. It does **not** use `ChargesTable` / `ChargeRowEditor`.
`ScheduleResponse.isVendorQuotation` in Revenue is TRUCKING: unrelated.

## 1. Scope

### Pages to change

| Path today | Becomes |
|---|---|
| `src/app/tariff/vendor/page.tsx` | Paged, sortable list of cards |
| `src/app/tariff/vendor/new/page.tsx` | Create form for a DRAFT card |
| `src/app/tariff/vendor/[vendorId]/page.tsx` | **Rename folder to `[vendorRateCardId]`.** Detail: header, Lines tab (with bands), History tab, action buttons |
| `src/app/tariff/vendor/[vendorId]/edit/page.tsx` | → `[vendorRateCardId]/edit`. Header form + lines editor, DRAFT only |
| `src/app/tariff/vendor/[vendorId]/VendorTariff.module.css` | moves with the folder |
| `src/lib/repos/tariff/vendor-tariff.ts` | **delete**; new `src/lib/repos/http/vendor-rate-cards.ts` (async, schema types) |
| new `src/components/tariff/VendorLinesTable.tsx`, `VendorLineEditor.tsx` | Cost grid and row editor (own components) |
| `src/lib/auth/nav.ts` | Menu "Vendor rate cards" → `/tariff/vendor`; route rows `[vendorRateCardId]`, `/edit`, `/new` |

### Dropped (G-M11 rows)

Category column, category / country filters (no such data), "vendors without a card" picker rule (several cards per vendor are normal),
procurement contact field (use `remarks`), client-side VQ numbering `nextQuotationNo()`, Approve / Un Approve pair, the sell-row fields
(selling rate, adjustable, max hours / qty, man-hour and material slabs), Export button (#38 Phase 2), "Delete → EXPIRED".

## 2. Data

### 2.1 List — `/tariff/vendor`

`GET /api/repair/vendor-rate-cards` → `PagedResultOfVendorRateCardDto` (rows **not** included).
Query: `page`, `pageSize` (≤ 200), `includeTotal`, `sort` = `cardNo | cardName | vendorPartyCode | effectiveFrom | effectiveTo | status`
(`-` = descending; default the server's: by vendor, latest first), filters `vendorPartyCode`, `status`, `branchId`, `inForce=true`.
`DataTable` in `serverPaging` mode with `usePaged`, one sortable column at a time.

Columns: `cardNo`, `cardName`, vendor (`vendorPartyCode` + name from `GET /api/master/parties?search=<code>`, cached), depot (`branchId` →
branch name; null = "All depots"), `currencyCode`, `effectiveFrom`, `effectiveTo` (blank = open), status badge, "In force" pill when `inForce`.
Filters: vendor (supplier search `GET /api/master/parties?role=SUPPLIER&search=`), status (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`,
`EXPIRED`, `CANCELLED` — the generated enum), depot (header depot by default, "All depots" when allowed), "In force only" toggle.
Row menu: View; Edit (DRAFT); Submit (DRAFT); Cancel (not CANCELLED).

### 2.2 Create — `/tariff/vendor/new`

`POST /api/repair/vendor-rate-cards` `SaveVendorRateCardRequest` → **200** `VendorRateCardDto` (DRAFT, `cardNo` numbered by the server),
then open `/tariff/vendor/{vendorRateCardId}/edit` to add lines.

| Field | Rule |
|---|---|
| `vendorPartyCode` | required; supplier search (`role=SUPPLIER`) |
| `cardName` | required |
| `currencyCode` | required, 3 letters; default the depot profile `currencyCode` (`GET /api/repair/setup/depot-profiles`) |
| `pricesIncludeTax` | checkbox, default false |
| `effectiveFrom` | required date; `effectiveTo?` |
| `branchId` | depot picker incl. "All depots" (null) |
| `vendorQuoteRef?`, `remarks?` | text (the old "procurement contact" goes into `remarks`) |
| `paymentTermCode?`, `creditDays?` | payment terms from `GET /api/revenue/lookups` → `paymentTerms` |

Problems: 422 `NO_SERIES` (the REPAIR_VRC number series is missing: show the title, "ask your administrator"); 400 field messages; 403 when the
user's grant is not tenant-wide.

### 2.3 Detail — `/tariff/vendor/[vendorRateCardId]`

`GET /api/repair/vendor-rate-cards/{vendorRateCardId}` → `VendorRateCardDto` with `lines[]`. 404 → "Not found or not in your depots".
Header: `cardNo` (shell title via `useShellTitle`), `cardName`, vendor, depot, currency, prices incl. tax, effective from / to, payment term,
credit days, vendor quote ref, status + "In force", `createdByName` (fallback "–"), `approvedByName` + `approvedAt`, `cancelReason`, `remarks`.
Stat cards: days remaining (from `effectiveTo`), line count. No "annualized estimate".

**Lines tab** (`VendorLinesTable`): #, `lineKind` (REPAIR / SERVICE), category, size, component / damage / repair (REPAIR) or
`serviceChargeCode` (SERVICE), `description`, `uomCode`, `labourHours` × `labourCostRate` + `materialCost` = **`unitCost`** (from the server,
read-only), "Bands" badge with a popover listing `quantityBands[] { fromQty, unitCost }`, `remarks`. Amounts in the card's `currencyCode`.

**History tab**: `GET /api/repair/vendor-rate-cards/{id}/audit` → `RepairAuditResponse.entries[]` (`at`, `actorName`, `action`, `summary`,
`reason`, `changes[]`), newest first, same timeline component as the tariff Activity tab.

### 2.4 Status flow and actions

Every action: `POST /api/repair/vendor-rate-cards/{id}/<action>` body `VendorRateActionRequest { rowVersion, reason? }` → 200 `VendorRateCardDto`.

```
DRAFT --submit--> PENDING_APPROVAL --approve--> APPROVED (inForce while today is inside its dates)
  ^                     |--reject (reason)--> back to DRAFT
  |_____________________|
DRAFT / PENDING_APPROVAL / APPROVED --cancel (reason)--> CANCELLED
```

| Button | Shown when | Notes |
|---|---|---|
| Edit | DRAFT | header and lines are DRAFT only |
| Submit | DRAFT, at least one line | |
| Approve | PENDING_APPROVAL | Not the card's maker when the setting `MAKER_CHECKER_REQUIRED` is on: the server answers 403 — show its message, do not hide the button by a client rule. Approving ends the vendor's card in force for the **same scope** the day before the new one starts: say so in the confirm dialog |
| Reject | PENDING_APPROVAL | reason required (dialog) → DRAFT |
| Cancel card | not CANCELLED | reason required (dialog) |

No un-approve, no delete. To change an APPROVED card: make a new card (same vendor and scope, later `effectiveFrom`) and approve it.
`EXPIRED` is in the enum but cards are not moved to it today: use `inForce` to say "not in force" (gap 22-3).
Problems: 422 `STATE` (wrong status for the action) → show `title` near the buttons; 409 `concurrency_conflict` → Reload; 403 → message;
400 → field messages.

### 2.5 Edit — `/tariff/vendor/[vendorRateCardId]/edit` (DRAFT only)

Two saves, one Save button, in this order:
1. Header — `PUT /api/repair/vendor-rate-cards/{id}` `SaveVendorRateCardRequest` (all fields of §2.2) + `rowVersion` → `VendorRateCardDto`.
2. Lines — `PUT /api/repair/vendor-rate-cards/{id}/lines` `SaveVendorRateLinesRequest { rowVersion, lines[] }` → `VendorRateCardDto`
   (use the `rowVersion` returned by step 1). The whole list is replaced; the list order is the line order.

Line editor (`VendorLineEditor`, `VendorRateLineInput`): `lineKind` first (REPAIR: `componentCode`, `repairCode`, `damageCode?`; SERVICE:
`serviceChargeCode` from `GET /api/master/charge-codes?moduleCode=REPAIR&PageSize=200`), `equipmentCategory?` (DRY, REEFER, TANK, FLAT,
OPEN_TOP, BULK, VENTILATED, PLATFORM, OTHER — generated enum), `sizeFt?` (10, 20, 40, 45, 48, 53), `description?`, `uomCode` (required,
`GET /api/master/uoms`), `labourHours`, `labourCostRate`, `materialCost` (all required numbers ≥ 0; send 0, not empty), `remarks?`.
Show the computed unit cost (hours × rate + material) as a preview; after save show the server's `unitCost`.
CEDEX pickers: `GET /api/repair/standards/vocabulary`, `GET /api/repair/standards/component-repairs?componentCode=`.

**Quantity bands (A9)** per line: table `fromQty` (> 0, unique) → `unitCost` (≥ 0), sorted ascending on save. Rule shown under the table:
"From this quantity, one unit costs …; below the first band the line's unit cost applies". No band = one flat unit cost (send `null`).
Server errors arrive on `lines[i].quantityBands`.

400 `errors["lines[2].repairCode"]` → row 3, field repair. 422 `STATE` when the card is no longer DRAFT (someone submitted it) → reload.

### 2.6 Cost lookup (used by the simulator of prompt 21 and later by estimates / sublets)

`GET /api/repair/vendor-rate-cards/lookup?vendorPartyCode=&branchId=&on=&lineKind=&equipmentCategory=&sizeFt=&componentCode=&damageCode=
&repairCode=&serviceChargeCode=&quantity=` → `VendorRateMatchDto[]`, most specific first: `cardNo`, `lineNo`, `unitCost`, `currencyCode`,
`quantityBands`, `quantity`, `unitCostForQuantity`. On the detail page add a small "Check a cost" box: quantity + keys of a line →
call the lookup for this card's vendor and depot, show `unitCostForQuantity` and which band applied.

## 3. Permissions and depot scope (prompt 10)

- List, detail, history, lookup: `can('repair.vendor_rate.view')` — a depot grant works; lists hold only the caller's depots (plus
  all-depot cards); another depot's card = 404.
- New, edit, submit, approve, reject, cancel: `canTenantWide('repair.vendor_rate.manage')` (vendor card edits stay tenant-wide; a depot grant
  gets 403). Hide the buttons otherwise.
- Supplier search uses Platform party reads (`mdm.*`); on 403 allow typing the vendor code.

## 4. Mock

- Fixtures: 3 suppliers; 6 cards: APPROVED in force (all depots, 10 lines, 2 with bands), APPROVED not in force (ended), PENDING_APPROVAL
  made by `manager`, DRAFT, CANCELLED (with `cancelReason`), one depot-only card at the second branch; names filled (`createdByName`,
  `approvedByName`).
- Routes: list (paging, `sort` incl. `-field`, unknown field = 400, the four filters, depot rule of prompt 10), create (200, numbered
  `VRC-…`; `NO_SERIES` switch in the dev toolbar), get, header PUT, lines PUT (computes `unitCost`, band checks), the four actions with
  their state rules (422 `STATE`), maker check (403 when the maker approves), "approve ends the card in force for the same scope the day
  before", audit entries per action, lookup with `quantity` → `unitCostForQuantity`.
- `scripts/contract-check.ts` covers them.

## 5. Tests, then acceptance checks

Tests: action buttons per status; unit-cost preview; band sort and duplicate check; band choice for a quantity (same rule as the server:
highest `fromQty` ≤ quantity, else the line's unit cost); `lines[i].field` error mapping; sort parameter in the list query.

**Mock mode** (`manager`, then `owner`):
1. `/tariff/vendor` lists 6 cards, sorts by `effectiveFrom` both ways, "In force only" leaves the in-force ones.
2. New card for a supplier, All depots → edit opens with `cardNo` shown; add a REPAIR line (2 h × 300 + 150 = 750) and a SERVICE line with
   bands 10 → 90, 50 → 80; Save → unit costs from the server.
3. Submit. As `manager` (maker) Approve → 403 message. As `owner` Approve → APPROVED; the older in-force card of the same scope now ends yesterday.
4. Reject on a PENDING card asks for a reason and returns it to DRAFT; Cancel asks for a reason; CANCELLED shows the reason.
5. History tab lists created, lines saved, submitted, approved.
6. "Check a cost": quantity 60 on the banded line → 80.
7. As `depotmgr`: the list shows only its depot's cards and all-depot cards; no New / Edit buttons.

**Real API** (local backend, SCT-TEST, REPAIR_MANAGER + a second manager user): steps 2–6. Write `RESULT_22_VENDOR_RATE_CARDS.md`.

## 6. Out of scope / later

Copy / revise of a vendor card (no route; gap 22-1). Excel import / export (#38 Phase 2). Vendor bills and sublets (prompt 19 / 13) use the
lookup but are wired there. Vendor sell-side bands by damage size (only quantity bands exist).

## 7. Backend gaps found

| # | Gap | Effect in the UI |
|---|---|---|
| 22-1 | No copy / revise route for a vendor card (gaps Ask #13) | A new card is typed from scratch; offer no Copy |
| 22-2 | No delete of a DRAFT card; only cancel with a reason | "Cancel card" on DRAFT too |
| 22-3 | `EXPIRED` is in the status enum but no job sets it (P10a) | Rely on `inForce`; EXPIRED badge kept for when it comes |
| 22-4 | Create answers 200, not 201 | Treat any 2xx as created |
| 22-5 | State errors are 422 `STATE` here, 409 in Revenue tariffs | Two error paths in the tariff area; keep them apart |
