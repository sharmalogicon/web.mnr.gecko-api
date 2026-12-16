# UI prompt 18 — Parts and stock: materials, stores / bins, stock, ledger, stock documents, reorder

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Goal: the parts area works on the Repair API — the catalogue is the
API's **material**, stock is per store and bin, and stock moves only through documents.

Order: area prompt 18 of 12–27 (after 17 PTI, before 19 purchasing).
Depends on: prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules) (and prompts 02–10, as prompt 11 §1 says).

Same rules as prompt 11 §2. Contract: `docs/UI-integration/openapi/repair-api.json` (digest sections "Repair — parts", "Repair — parts
purchasing" (reorder only), "Repair — stock"). Gap rows: `gaps/09-parts.md` (G-M09-xx; several are fixed since 28 Nov, see §7).
Owner decisions: #32 (description, categories from a code list, usage computed on the page), #33 (stores / bins / stock-document screens
are built with parts), #13 (shared masters in master data).

## 1. Scope

### Pages to change
| Page | Change |
|---|---|
| `src/app/parts/page.tsx` (Parts Catalogue) | Rows = `MaterialListItemDto` from the paged list; store picker; reorder banner; real actions (G-M09-01…19) |
| `src/app/parts/[id]/page.tsx` (+ `PartDetail.module.css`) | URL carries `materialId` (guid). Cards: header, stock by store / bin, stocking rules, supplier offers, pack units, ledger, usage (G-M09-20…34) |
| `src/app/parts/new/page.tsx` | Real create form (`SaveMaterialRequest`); initial stock / minimum / location leave the form (G-M09-35…46). Same form serves edit |
| `src/lib/repos/parts.ts` | Replaced by `src/lib/repos/http/parts.ts` (materials, stores, bins, stock, ledger, documents, reorder, uoms) |
| `src/lib/auth/nav.ts` | Parts menu: Catalogue, Stock, Stock documents, Reorder, Stores & bins (+ prompt 19 adds Purchase orders, Receipts). Route rows below |

### Pages to add
| Route | What |
|---|---|
| `/parts/[id]/edit` | The `/parts/new` form pre-filled from `GET /parts/materials/{id}`, sends `rowVersion` |
| `/parts/stock` | Stock balances per material × store × bin |
| `/parts/ledger` | Stock movements (filters material, store, dates) — "View full history" lands here with `?materialId=` |
| `/parts/documents` | Stock documents list |
| `/parts/documents/new?type=ADJ|TRF|CNT|RTV` | One editor, fields by type (§3.6) |
| `/parts/documents/[id]` | Document detail + action bar |
| `/parts/reorder` | Reorder list, "Raise purchase orders" |
| `/parts/stores` | Stores per depot with their bins (decision #33) |

### Dropped
- "Location" free text, "Initial stock", "Minimum level" on the material form (G-M09-41…43): they are a stocking rule and an OPENING document.
- The invented "Min" heuristic, `StockBadge` fixed rule, "Last order" mock text, nearest-SKU suggestion on not-found (G-M09-06, -05, -27, -20).
- Hard-coded category lists (two different ones today) — decision #32: code list `MATERIAL_CATEGORY`.
- `$` / `฿` literals: money in the row's `currencyCode`.

## 2. Permission seam and depot scope (prompt 10)
| Code | Where |
|---|---|
| `repair.part.view` | menu, every page here, reads (also stock, ledger, documents list, reorder, stores, bins, uoms) — depot grant works |
| `repair.part.manage` | **tenant-wide**: material create / edit / delete, stocking rules, stores, bins → `canTenantWide('repair.part.manage')` |
| `repair.stock.adjust` | ADJ documents (incl. OPENING) |
| `repair.stock.count` | CNT documents |
| `repair.stock.issue` | TRF documents |
| `repair.stock.receive` | RTV documents |
| `repair.stock.approve` | Approve / Reject of a PENDING_APPROVAL document (or the policy level's own permission: the server decides) |
| `repair.purchase.manage` | "Order now" / "Raise purchase orders" (reorder) |

The server picks the document permission by `docType` (ADJ → adjust, CNT → count, TRF → issue, RTV → receive). Show the "New …" button
per type with `can(<that code>)`; on 403 show the standard message.
Depot: lists that take `branchId` send `useDepot().branchId` (stores, stock, documents, reorder). Materials are tenant master data (no depot).
The store picker on every page = `GET /parts/stores?branchId=` of the current depot; "All depots" → stores of every depot grouped by depot.

## 3. Pages

### 3.1 `/parts` — catalogue
- **Data:** `GET /api/repair/parts/materials` paged: `q` (code or name, debounced 300 ms), `categoryCode`, `active` (Active / Inactive /
  All → `true` / `false` / omitted), `storeId` (optional), `page`, `pageSize`, `includeTotal`, `sort` ∈ `materialCode|nameEn|
  materialCategoryCode|baseUomCode|isActive`.
- **Columns:** Code `materialCode` · Name `nameEn` · Category (label from the code list) · UoM `baseUomCode` · On hand `qtyOnHand` ·
  Value `stockValue` · Std cost `standardCost` + `currencyCode` · Active `isActive` (inactive rows greyed). With a store picked also
  Reorder point `reorderPoint`, Available `qtyAvailable`, and a "Below reorder" badge when `belowReorder` is true.
- **Cards:** Materials (`totalCount`) · Below reorder (count of `GET /parts/reorder?branchId=&storeId=`) · Out of stock (rows with
  `qtyOnHand == 0` on the current page — label it "on this page") · Stock value (Σ `stockValue` of `GET /parts/stock` with the same
  store/depot, read with `listAll`). Drop Revenue MTD-style cards.
- **Reorder banner:** first 3 `ReorderProposalDto` (material, store, on hand / reorder point, proposed qty); "View all" → `/parts/reorder`.
- **Row actions:** View → `/parts/{materialId}`. Edit → `/parts/{materialId}/edit`. Order more → prompt 19's `/parts/purchase-orders/new?materialId=`
  (until 19 is done: hide). Order now (on a banner row) → `POST /parts/reorder/purchase-orders` `{ branchId, storeId, materialIds: [id] }` →
  `PurchaseOrderDto[]`; toast with each `poNo`. Delete → confirm → `DELETE /parts/materials/{id}?rowVersion=` (rowVersion from `GET` of
  the material) → 204; 409 (stock or open PO lines) → show `title` / `detail`.
- Header buttons: "Add material" → `/parts/new`; "Purchase orders" → `/parts/purchase-orders` (prompt 19; hide until then).

### 3.2 `/parts/[id]` — material detail
- **Data:** `GET /parts/materials/{materialId}` → `MaterialDto`; `GET /parts/materials/{id}/stores` → `MaterialStoreDto[]`;
  `GET /parts/stock?materialId=&branchId=` (paged, `listAll`) → `StockBalanceDto`; `GET /parts/stock/ledger?materialId=&storeId=` (paged).
  404 → not-found state "Not found or not in your depots". `useShellTitle(materialCode)`.
- **Header:** `materialCode`, `nameEn`, `nameLocal`, category label, `baseUomCode`, `isStockTracked`, `isActive`, `cedexComponentCode`,
  `legacyRef`, `description` (decision #32), `standardCost` + `currencyCode`, preferred supplier (`preferredSupplierPartyCode` + name).
- **Stock by store / bin:** store `storeCode`, bin `binCode` (or "—"), `qtyOnHand`, `qtyReserved`, `qtyAvailable`, `avgUnitCost`,
  `stockValue`, `lastMovementAt`.
- **Stocking rules** (one row per `MaterialStoreDto`): store, default bin `defaultBinCode`, `reorderPoint`, `reorderQty`, `maxQty`,
  on hand, reserved, avg cost; a bar on-hand vs reorder point / max. Edit inline → `PUT /parts/materials/{id}/stores/{storeId}`
  `SaveMaterialStoreRequest { defaultBinId?, reorderPoint?, reorderQty?, maxQty?, rowVersion }` (bin picker = `GET /parts/stores/{storeId}/bins`).
  "Add store" = the same PUT without `rowVersion` for a store not yet listed. Remove → `DELETE …/stores/{storeId}?rowVersion=` → 204
  ("the stock stays"). Buttons only with `canTenantWide('repair.part.manage')`.
- **Supplier offers** (`suppliers[]`): supplier code + name, `supplierPartNo`, `uomCode`, `unitPrice` `currencyCode`, `leadDays`,
  `minOrderQty`, `validFrom` – `validTo`; the preferred one marked. **Pack units** (`uoms[]`): `uomCode`, `factorToBase`.
  Supplier names: Platform `GET /api/master/suppliers/{partyCode}` (`nameEn`), cached per code (GAP 18-3).
- **Movements:** the latest 20 ledger rows (`postedAt`, label of `movementType`, `qty` signed, `unitCost`, `amount`, `qtyAfter`, store,
  `sourceDocNo` linking to `/parts/documents/{sourceDocId}` for ADJ / TRF / CNT / RTV, to prompt 19's receipt for GRN, to the work order
  for ISS / RTN; `workOrderNo`, `caseNo`, `containerNo` when present). "View full history" → `/parts/ledger?materialId=`.
- **Usage** (decision #32, computed on the page): read ledger `from = today − 90 depot days` with `listAll`; usage = Σ ISSUE qty − Σ
  ISSUE_RETURN qty (as positive numbers); "Avg monthly usage" = usage / 3; "Days of stock" = total available / (usage / 90), "—" when usage is 0.
- **Recent usage:** the ISSUE rows of the same read: WO no. / case no. / container / date / qty; click → work order (prompt 13) or case.
- **Actions:** Edit, Delete (as 3.1), "Add opening stock" → `/parts/documents/new?type=ADJ&reason=OPENING&materialId=`, Order more.

### 3.3 `/parts/new`, `/parts/[id]/edit` — material form
- **Body** `SaveMaterialRequest`: `materialCode` (required), `nameEn` (required), `nameLocal`, `materialCategoryCode` (required, select),
  `baseUomCode` (required, select), `description`, `cedexComponentCode` (picker from `GET /api/repair/standards/vocabulary` components),
  `standardCost` + `currencyCode` (default the depot profile currency), `preferredSupplierPartyCode` (supplier search: Platform
  `GET /api/master/suppliers?search=`), `isStockTracked` (default on), `isActive` (default on), `legacyRef`, `uoms[] { uomCode, factorToBase }`,
  `suppliers[] { supplierPartyCode, uomCode, unitPrice, currencyCode, validFrom, validTo?, supplierPartNo?, leadDays?, minOrderQty? }`,
  `rowVersion` on edit.
- **Lookups:** categories `GET /api/master/code-lists/MATERIAL_CATEGORY` (`code`, `descriptionEn`, `descriptionLocal`; active only). If
  it answers an empty list, show a text field with the hint "No categories set up in master data" (GAP 18-1). Units: `GET /api/repair/parts/uoms`
  (`uomCode`, `name`).
- **Create:** `POST /parts/materials` → `MaterialDto` → go to `/parts/{materialId}` and offer "Add opening stock" and "Set a stocking rule".
- **Edit:** `PUT /parts/materials/{id}`. Code and base unit are fixed once stock moved: the server answers 409 with its `code` / `title` —
  show it above the form; do not guess in the browser.
- **Errors:** 400 → under the field (`suppliers[0].unitPrice`…); 409 `duplicate` (code taken) → above the form; `concurrency_conflict` → Reload.
- Summary side card: echo of the form, currency from the form; no stock figure.

### 3.4 `/parts/stock` — balances
`GET /parts/stock` paged: `storeId`, `materialId`, `branchId`, `nonZero` (default true, toggle "Show empty bins"), `sort` ∈ `storeCode|
materialCode|nameEn|binCode|qtyOnHand|qtyReserved|qtyAvailable|avgUnitCost|stockValue|lastMovementAt`. Columns = `StockBalanceDto`.
Buttons: "Start a count" (→ CNT editor with the store), "Stock position report" → report viewer with `STOCK_POSITION` (prompt 26 / dashboard).

### 3.5 `/parts/ledger`
`GET /parts/stock/ledger` paged: `materialId`, `storeId`, `sourceDocId`, `from`, `to` (depot day `yyyy-MM-dd`), `sort` ∈ `postedAt|
movementType|qty|amount|sourceDocNo`. Columns: posted, store (code from the stores list), material code, movement label, qty, unit cost,
amount `currencyCode`, qty after, avg cost after, document no. (link as 3.2), WO / case / container. A row with `reversesStockLedgerId` shows
"Reversal". Movement labels: OPENING Opening · RECEIPT Received · ISSUE Issued to job · ISSUE_RETURN Returned from job · VENDOR_RETURN Returned
to supplier · ADJUST_IN / ADJUST_OUT Adjustment + / − · TRANSFER_OUT / TRANSFER_IN Transfer out / in · COUNT_VARIANCE Count variance · REVERSAL Reversal.

### 3.6 Stock documents — `/parts/documents`, `/new`, `/[id]`
- **List:** `GET /parts/stock-documents` paged: `docType`, `status`, `storeId`, `branchId`, `sort` ∈ `docNo|docType|docDate|reasonCode|
  status|postedAt`. Tabs by status: Draft · Pending approval · Posted · Cancelled (APPROVED is a passing state — show it under Posted's
  neighbour as its own chip if it comes). Type filter ADJ / TRF / CNT / RTV / ISS / RTN (ISS / RTN are made by work orders: read-only, link
  `workOrderNo`).
- **Editor** (`POST /parts/stock-documents`, `PUT /{id}` with `rowVersion`) — `SaveStockDocumentRequest { docType, storeId, lines[],
  toStoreId?, supplierPartyCode?, reasonCode?, docDate?, remarks? }`; lines `StockDocumentLineInput { materialId, qty?, countedQty?, uomCode?,
  binId?, toBinId?, unitCost?, remarks? }`:

| Type | Header | Lines |
|---|---|---|
| ADJ | store, `reasonCode` ∈ OPENING · DAMAGED · EXPIRED · LOST · FOUND · WRITE_OFF · CORRECTION, date, remarks | material, bin, `qty` (signed: + in, − out), `unitCost` (required for OPENING / FOUND; default the store avg cost) |
| TRF | from store, `toStoreId` (different store), date | material, from bin `binId`, to bin `toBinId`, `qty` |
| CNT | store, date | material, bin, `countedQty`; after save show `systemQty` and the variance (`countedQty − systemQty`) |
| RTV | store, `supplierPartyCode`, date | material, bin, `qty`, `unitCost` |

  Material picker = `GET /parts/materials?q=` (pageSize 20). Pack unit from the material's `uoms[]` (default `baseUomCode`). The reason
  list above is the server's list (`StockDocuments.Reasons`); it is not in the contract (GAP 18-2).
- **Detail** `GET /parts/stock-documents/{id}` → `StockDocumentDto`: `docNo`, type, `status`, `reasonCode`, store / to store, supplier,
  dates, `approvedAt` / `postedAt`, lines with `systemQty` / `countedQty`, "History" tab `GET /parts/stock-documents/{id}/audit`.
- **Actions** (`PartsActionRequest { rowVersion, reason? }`):

| Status | Actions |
|---|---|
| DRAFT | Edit · Post `POST /{id}/post` (→ POSTED, or PENDING_APPROVAL when an ADJ / CNT reaches the `STOCK_ADJUSTMENT` policy: toast "Sent for approval") · Cancel `/cancel` (reason) |
| PENDING_APPROVAL | Approve `/approve` (→ posted) · Reject `/reject` (reason → DRAFT) · Cancel |
| APPROVED, POSTED, CANCELLED | none (read-only) |

  Errors: 422 `STATE` (wrong status) and other 422s (stock would go negative, store mismatch…) → show `title`; 409 `concurrency_conflict`
  → Reload. **Approve / Reject answer 403 with the server's title** in two cases: the caller lacks the policy level's permission ("Approving
  this document needs …"), or maker-checker (setting `MAKER_CHECKER_REQUIRED`, default on: "Maker-checker: the person who raised the
  document does not approve it"). On these two action buttons show the 403 `title`, not the fixed "no permission" text.

### 3.7 `/parts/reorder`
`GET /parts/reorder?branchId=&storeId=` → `ReorderProposalDto[]` (array). Columns: store `storeCode`, material `materialCode` `nameEn`,
on hand, reserved, on order `qtyOnOrder`, reorder point, reorder qty, max, proposed `proposedQty` `baseUomCode`, supplier
`supplierPartyCode` (+ name), order qty `orderQty` `orderUomCode`, `unitPrice` `currencyCode`. Rows with no supplier: badge "No offer"
and not tickable. Tick rows → "Raise purchase orders" → `POST /parts/reorder/purchase-orders { branchId, storeId?, materialIds }` →
`PurchaseOrderDto[]` (DRAFT, one per store / supplier / currency): list the `poNo`s with links to prompt 19's PO page. Quantities are
changed on the DRAFT PO, not here.

### 3.8 `/parts/stores` — stores and bins (decision #33)
- `GET /parts/stores?branchId=` → `StoreDto[]` (`storeCode`, `name`, `isDefault`, `isActive`). Add / edit: `POST /parts/stores`,
  `PUT /parts/stores/{id}` `SaveStoreRequest { branchId, storeCode, name, isDefault, isActive, rowVersion? }` (depot fixed after create);
  Delete `DELETE /parts/stores/{id}?rowVersion=` → 204, 409 when it holds stock or open documents.
- Expand a store → `GET /parts/stores/{storeId}/bins` → `BinDto[]`; add / edit `POST|PUT …/bins[/{binId}]` `SaveBinRequest { binCode,
  description?, isActive, rowVersion? }`; delete `?rowVersion=` (409 while it holds stock).
- Writes only with `canTenantWide('repair.part.manage')`; others see the list read-only. One default store per depot: the server refuses a
  second (show its 409 text).

## 4. Mock
Add to `src/lib/api/mock/` (same fields, enum values, codes as the contract; the contract tests check them):
- Fixtures: 2 stores per active mock depot (one default), 4–8 bins each; 70 materials (paging) over 6 categories, 3 with `nameLocal`, 10
  inactive, 15 with supplier offers, 5 with two pack units; stock balances for 50 of them; 300 ledger rows of every `movementType`
  (ISSUE rows with `workOrderNo` / `caseNo` / `containerNo`); 25 stock documents of each status and type; stocking rules so that 8 rows
  are below reorder (3 without a supplier).
- Routes: every route of §3 incl. `GET /parts/uoms`, `GET /api/master/code-lists/MATERIAL_CATEGORY`, `GET /api/master/suppliers[/{code}]`,
  audit of a stock document.
- Rules the mock enforces: paging and `sort` (unknown field 400); `q` prefix match; material delete 409 when stock > 0; store delete 409
  when it holds stock; code change after stock moved 409; posting changes balances and writes ledger rows; ADJ with |value| ≥ 10,000 goes
  PENDING_APPROVAL; approve by the maker → 403 "Maker-checker: …" title; actions in the wrong status → 422 `STATE`; stale rowVersion →
  409 `concurrency_conflict`; reorder raise → DRAFT POs grouped by store / supplier / currency (shared with prompt 19's PO fixtures).
- `depotmgr` (prompt 10): material / store / bin writes → 403; another depot's document by id → 404.

## 5. Tests and acceptance
**Tests (vitest):**
1. Contract: every new mock answer conforms to its schema (`MaterialListItemDto`, `MaterialDto`, `MaterialStoreDto`, `StoreDto`, `BinDto`,
   `UomDto`, `StockBalanceDto`, `StockLedgerDto`, `StockDocumentDto`, `ReorderProposalDto`, `PurchaseOrderDto`).
2. Stock document editor: the fields and line columns per `docType` (table of 3.6); OPENING requires `unitCost`; TRF refuses the same store.
3. Action map: status → offered actions for stock documents matches 3.6 (from the generated enum, every value covered).
4. Usage maths: ISSUE − ISSUE_RETURN over 90 days; zero usage → "—".
5. Permission: `store` mock user sees Catalogue, Stock, Documents, New ADJ / CNT; not "Add material" (tenant-wide manage); `depotmgr` gets
   403 on a material save.

**Acceptance — mock mode (`owner`):**
1. `/parts`: 70 materials over pages, sort by name, search "PAN", filter a category, pick a store → reorder columns + badges.
2. Add a material with two pack units and one supplier offer → lands on its page; add opening stock (ADJ / OPENING, 10 @ 250) → Post →
   stock card shows 10, ledger shows OPENING.
3. Set a stocking rule (reorder point 15) → material appears on `/parts/reorder` → Raise PO → a DRAFT `PO-…` is listed.
4. Transfer 4 to the second store → both stores show the move. Count sheet: counted 5 vs system 6 → variance −1 after post.
5. A large ADJ goes PENDING_APPROVAL; Approve as `owner` → 403 maker-checker title shown; switch to `manager` → Approve → POSTED.
6. Delete the material → 409 "has stock" shown. Stale edit in two tabs → Reload offered.
**Against the real API** (SCT-TEST tenant, SCT-TEST owner login as RESULT_01 says; never a real customer's login): steps 1–4 at one depot;
check a 404 on another depot's document as `depotmgr`-like user if one exists. If the APIs do not run, write "real API not checked".

## 6. Out of scope / later
- Purchase orders, receipts, vendor bills: prompt 19. Issue / return of parts to a work order (ISS / RTN): prompt 13 (work orders).
- Material category list maintenance: master-data admin (decision #13), not this app.
- Server-side "usage" field (decision #32: computed on the page).
- Stock valuation by period / costing method selection: not in the API (`COSTING_METHOD` dropped, prompt 03 row 3).

## 7. Backend gaps found
| Id | Route / field | What is missing | Page meanwhile |
|---|---|---|---|
| GAP 18-1 | `GET /api/master/code-lists/MATERIAL_CATEGORY` | Decision #32 says categories come from this list; the contract has the generic code-list route but nothing documents that the category exists / is seeded, and `SaveMaterialRequest.materialCategoryCode` is a free string (no validation documented) | Select from the list; free text with a hint when empty |
| GAP 18-2 | `SaveStockDocumentRequest.docType`, `.reasonCode` | Plain `string` in the request (the DTO has the `docType` enum; `reasonCode` has none). The ADJ reasons (OPENING … CORRECTION) exist only in server code | Hard-code the 7 reasons in one constant marked `// GAP 18-2` |
| GAP 18-3 | `MaterialSupplierDto`, `PurchaseOrderListItemDto`, `ReorderProposalDto` | No supplier name beside `supplierPartyCode` (G-M09-26): one Platform call per code | Cache supplier names per code (react-query, 10 min) |
| GAP 18-4 | Material list cards | No count of "out of stock" / total stock value for a filter; the page sums pages | Label "on this page" / sum via `listAll` of `/parts/stock` |
