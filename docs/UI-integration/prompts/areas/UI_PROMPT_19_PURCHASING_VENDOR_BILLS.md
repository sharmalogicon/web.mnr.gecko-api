# UI prompt 19 — Purchasing and vendor bills: purchase orders, goods receipts, vendor bills, exports

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Goal: the depot can buy parts (PO with approval → send → receive) and key
the vendors' invoices against what was received or sublet, then export approved bills to the accounts system. **No screen exists today.**

Order: area prompt 19 of 12–27 (after 18 parts, before 20 billing).
Depends on: prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules) (and prompts 02–10), prompt 18 (stores, bins, material picker, reorder).

Same rules as prompt 11 §2. Contract: `repair-api.json` (digest "Repair — parts purchasing", "Repair — vendors" vendor-bill routes,
"Repair — audit" for the History tabs), Platform `platform-api.json` (suppliers, tax codes, FX rate). Gap rows: `gaps/13-procurement.md`
(G-M13B-xx; several fixed since 28 Nov, see §7). Owner decision **#35**: menu under Parts + a Vendor bills menu; "mark sent" for go-live
(the PO PDF came with batch 8, so print it too); `GET /vendor-bills/billable` (built); generic CSV — batch 8 added SAP_B1 and CUSTOM layouts.
Batch 8 (prompt 09 rows 2, 5, 11): receipt FX fields, PO PDF, export formats.

## 1. Scope

### Pages to add (all new)
| Route | What |
|---|---|
| `/parts/purchase-orders` | PO list |
| `/parts/purchase-orders/new` (`?materialId=` pre-fills one line) | PO editor (DRAFT) |
| `/parts/purchase-orders/[id]` | PO detail: lines with received qty, receipts, action bar, PDF, History |
| `/parts/receipts` | Goods receipt list |
| `/parts/receipts/new?purchaseOrderId=` / `?direct=1` | Receipt editor: against a PO, or direct |
| `/parts/receipts/[id]` | Receipt detail + action bar |
| `/vendor-bills` | Vendor bill list (tab "Exports" for batches) |
| `/vendor-bills/new`, `/vendor-bills/[id]` | Bill editor / detail |

### Pages to change
| Page | Change |
|---|---|
| `src/lib/auth/nav.ts` | Parts menu + "Purchase orders", "Receipts"; new top menu "Vendor bills" (`/vendor-bills`). Route-table rows for every page above |
| `src/app/parts/page.tsx`, `src/app/parts/[id]/page.tsx`, `/parts/reorder` (prompt 18) | Show the "Order more" / "Purchase orders" / PO links that prompt 18 hid; material page: link "Purchase orders of this material" → `/parts/purchase-orders?materialId=` |
| `src/lib/repos/http/` | New `purchasing.ts` (POs, receipts) and `vendor-bills.ts` |

### Dropped
- `/parts/orders` (the dead link on `/parts`): replaced by `/parts/purchase-orders` (G-M09-18).
- PO e-mail to the supplier (decision #35: "mark sent"; e-mail later).

## 2. Permission seam and depot scope
| Code | Where |
|---|---|
| `repair.purchase.view` | menus, PO and receipt lists / details, PO PDF |
| `repair.purchase.manage` | New / edit PO, Submit, Send, Cancel, Close |
| `repair.purchase.approve` | Approve / Reject a PENDING_APPROVAL PO (the `PURCHASE_ORDER` policy level may name another permission: the server decides) |
| `repair.stock.receive` | New / edit / delete / post / reverse a receipt |
| `repair.vendor_bill.view` | Vendor bills menu, list, detail, billable list, export fields, export file |
| `repair.vendor_bill.manage` | Key / edit / submit / approve / reject / dispute / cancel a bill |
| `repair.vendor_bill.export` | "Export approved bills" |

All of these are per-depot (D8): `can(code)` at the header depot. The PO's depot is its store's depot; a receipt's is its store's; a vendor
bill sends `branchId` in the body (the header depot; "All depots" → ask for the depot in the form).
Approve buttons: an approve refused for maker-checker or a missing policy permission answers **403 with a title** ("Approving this order
needs …", "Maker-checker: the person who … does not approve it"): show that title on the action, not the fixed "no permission" text.

## 3. Pages

### 3.1 Purchase orders
- **List** `GET /api/repair/parts/purchase-orders` paged: `status`, `supplierPartyCode`, `storeId`, `branchId` (header depot), `materialId`,
  `sort` ∈ `poNo|supplierPartyCode|orderDate|expectedDate|totalAmount|status`. Status tabs: All · Draft · Pending approval · Approved · Sent
  · Partial · Received · Closed · Cancelled (`PurchaseOrderListItemDto.status`). Columns: `poNo`, supplier code + name (GAP 19-1), store
  (code from `GET /parts/stores`, cached by `storeId`), `orderDate`, `expectedDate` (red when past and not RECEIVED / CLOSED / CANCELLED),
  `totalAmount` `currencyCode`, status badge. Supplier filter = supplier search picker (Platform `GET /api/master/suppliers?search=`).
- **Editor** (DRAFT only) `POST /parts/purchase-orders` / `PUT /{id}` → `SavePurchaseOrderRequest { storeId, supplierPartyCode, lines[],
  orderDate?, expectedDate?, currencyCode?, pricesIncludeTax, remarks?, rowVersion? }`; line `PurchaseOrderLineInput { materialId, qty,
  uomCode?, unitPrice?, taxRate, taxCode?, description? }`.
  - Store picker (depot's stores, default store first). Supplier picker shows `supplierStatus`; a supplier not ACTIVE is greyed with its
    `statusReason`. Currency defaults to the supplier's `defaultCurrency`, else the depot currency.
  - Lines: material search (`GET /parts/materials?q=&active=true`), pack unit from the material's `uoms[]`, qty, unit price (**leave empty
    to take the supplier's offer** — say so in the placeholder), tax code picker from Platform `GET /api/master/tax-codes` (active;
    `taxRate` = its `ratePct`; default the `isDefaultForType` VAT code), description.
  - Totals come from the server answer (`subtotalAmount`, `taxAmount`, `totalAmount`); before the first save show "calculated on save".
  - 400 → field errors (`lines[1].qty`); 409 `concurrency_conflict` → Reload; 422 on PUT when not DRAFT → title.
- **Detail** `GET /parts/purchase-orders/{id}` → `PurchaseOrderDto`. `useShellTitle(poNo)`. Header: supplier, store, dates, currency,
  `pricesIncludeTax`, totals, `approvedAt` (+ approver), `sentAt`, `cancelReason`, `remarks`. Lines: `lineNo`, `materialCode`, description,
  `qtyOrdered` / `qtyReceived` `uomCode` (bar), `unitPrice`, `taxCode` `taxRate`, `lineAmount`, line status OPEN / CLOSED / CANCELLED.
  Receipts card: `GET /parts/receipts?purchaseOrderId=` (grnNo, date, status, total). Tabs: History `GET /parts/purchase-orders/{id}/audit`.
  "Print" → `GET /parts/purchase-orders/{id}/pdf` (application/pdf, new tab).
- **Actions** (`PartsActionRequest { rowVersion, reason? }`, each answers the new `PurchaseOrderDto`):

| Status | Actions |
|---|---|
| DRAFT | Edit · Submit `/submit` (→ APPROVED, or PENDING_APPROVAL when a `PURCHASE_ORDER` policy reaches the total: toast "Sent for approval") · Cancel `/cancel` (reason) |
| PENDING_APPROVAL | Approve `/approve` · Reject `/reject` (reason → DRAFT) · Cancel |
| APPROVED | Print · Mark sent `/send` · Receive (→ 3.2) · Cancel |
| SENT | Print · Receive · Close `/close` (short-close, reason: "what is not received is not coming") · Cancel (only while nothing is received) |
| PARTIAL | Receive · Close |
| RECEIVED, CLOSED, CANCELLED | Print only |

  A wrong status → 422 `STATE` (title). Cancel after a receipt → 422 (title). Reason dialogs: 3–500 characters.

### 3.2 Goods receipts
- **List** `GET /parts/receipts` paged: `status` (Draft · Posted · Reversed), `purchaseOrderId`, `storeId`, `supplierPartyCode`, `sort` ∈
  `grnNo|supplierPartyCode|deliveryNoteNo|receivedDate|totalAmount|status|postedAt`. No `branchId` filter: the header depot (X-Branch-Id)
  narrows it; the store filter lists the depot's stores. Columns: `grnNo`, `poNo` (link), supplier, `deliveryNoteNo`, `receivedDate`,
  `totalAmount` `currencyCode`, status, `postedAt`.
- **Editor** `POST /parts/receipts` / `PUT /{id}` → `SaveGoodsReceiptRequest { lines[], storeId?, purchaseOrderId?, supplierPartyCode?,
  deliveryNoteNo?, receivedDate?, remarks?, rowVersion? }`; line `GoodsReceiptLineInput { qty, purchaseOrderLineId?, materialId?, uomCode?,
  unitCost?, binId? }`.
  - **Against a PO** (`?purchaseOrderId=`): read the PO; one row per OPEN line with qty to come = `qtyOrdered − qtyReceived` (pre-filled,
    editable, 0 = not this time — leave the row out of the body), bin picker (`GET /parts/stores/{storeId}/bins`, default = the material's
    default bin from `GET /parts/materials/{id}/stores`). Send `purchaseOrderId` + `purchaseOrderLineId` per line.
  - **Direct** (`?direct=1`): store, supplier, material lines with qty, pack unit, `unitCost`. The server allows it up to the depot setting
    `DIRECT_RECEIPT_LIMIT` (default 0 = never): above it → 422 `STATE` "raise a purchase order" — show it above the form with a link "New PO".
  - Delivery note no., received date (depot day), remarks.
- **Detail** `GET /parts/receipts/{id}` → `GoodsReceiptDto`: header, lines (`materialCode`, bin, `qty` `uomCode`, `qtyBase`, `unitCost`,
  `lineAmount`, "Billed on {billNo}" when `billNo` is set → link `/vendor-bills/{vendorBillId}`), History `GET /parts/receipts/{id}/audit`.
  **FX** (prompt 09 row 2): when `currencyCode` ≠ the depot currency, show `proposedFxRate` while DRAFT ("1 {currency} = {rate} {depot
  currency}, proposed") and `fxRate` / `fxRateType` / `fxRateDate` once POSTED (kept rate).
- **Actions:**

| Status | Actions |
|---|---|
| DRAFT | Edit · Post `POST /{id}/post` `PostReceiptRequest { rowVersion, fxRate? }` · Delete `DELETE /{id}?rowVersion=` (204) |
| POSTED | Reverse `POST /{id}/reverse` `PartsActionRequest { rowVersion, reason }` |
| REVERSED | none |

  Post dialog on a foreign-currency receipt: rate field pre-filled with `proposedFxRate` (editable; empty = the server's rate); same currency
  → no dialog. Reverse refused when the stock was already used → 422 (title). Delete of a non-DRAFT → 422.

### 3.3 Vendor bills
- **List** `GET /api/repair/vendor-bills` paged: `vendorPartyCode`, `status`, `matchStatus`, `branchId`, `exportBatchRef`, `sort` ∈ `billNo|
  vendorPartyCode|vendorInvoiceNo|vendorInvoiceDate|dueDate|totalAmount|varianceAmount|matchStatus|status`. Tabs: Draft · Pending approval
  · Approved · Exported · Cancelled · Exports (3.4). Columns: `billNo`, vendor (code + name), `vendorInvoiceNo`, `vendorInvoiceDate`,
  `dueDate` (red when past and not EXPORTED / CANCELLED), `totalAmount` `currencyCode`, `expectedAmount`, `varianceAmount` (red ≠ 0),
  match badge (`matchStatus` PENDING / MATCHED / VARIANCE / DISPUTED), status, `exportBatchRef`. Link "Aging report" → report viewer
  `VENDOR_BILL_AGING`.
- **Editor** (DRAFT) `POST /vendor-bills` / `PUT /{id}` → `SaveVendorBillRequest { branchId, vendorPartyCode, vendorInvoiceNo,
  vendorInvoiceDate, lines[], receivedDate?, dueDate?, currencyCode?, taxAmount, remarks?, rowVersion? }`; line `VendorBillLineInput
  { billedAmount, quantity, woSubletId?, goodsReceiptLineId?, description?, remarks? }`.
  - Header: vendor (supplier picker), vendor invoice no. (once per vendor: 409 `duplicate` → above the form), invoice date, received date,
    due date (default invoice date + supplier `creditTermDays` when known), currency, tax amount (as on the vendor's paper), remarks.
  - **Line picker** (decision #35): `GET /vendor-bills/billable?vendorPartyCode=&branchId=` (paged, oldest first) → `VendorBillableDto`:
    kind (`sourceKind` SUBLET / GOODS_RECEIPT), `ref`, `description`, `quantity`, `expectedAmount` `currencyCode`, `at`. Tick rows → a line
    each with `woSubletId` or `goodsReceiptLineId`, quantity, `billedAmount` pre-filled with `expectedAmount` (editable). "Add other line"
    → OTHER (no source id; description required).
  - After save the answer shows per line `expectedAmount`, `billedAmount`, `varianceAmount` and the tolerance badge (`toleranceStatus`
    MATCHED / WITHIN_TOLERANCE / OVER_TOLERANCE / NO_SOURCE / DISPUTED / PENDING), and on the header `matchStatus`, `expectedAmount`,
    `varianceAmount`, `tolerancePct`. Never compute the match in the browser.
- **Detail** `GET /vendor-bills/{id}` → `VendorBillDto` (+ lines: `woNo` link to the work order, `grnNo` link to the receipt), `disputeReason`,
  `approvedAt`, `exportBatchRef` / `exportedAt`, `cancelReason`. History `GET /vendor-bills/{id}/audit`.
- **Actions** (`VendorBillActionRequest { rowVersion, reason? }`):

| Status (matchStatus) | Actions |
|---|---|
| DRAFT | Edit · Submit `/submit` (MATCHED → APPROVED by the system; VARIANCE → PENDING_APPROVAL) · Dispute `/dispute` (reason → DRAFT + DISPUTED) · Cancel `/cancel` (reason) |
| DRAFT (DISPUTED) | Edit (a save re-matches) · Submit · Cancel |
| PENDING_APPROVAL | Approve `/approve` (VENDOR_BILL policy; not the maker) · Reject `/reject` (reason → DRAFT) · Dispute · Cancel |
| APPROVED | Cancel · included in the next export |
| EXPORTED, CANCELLED | none |

  Cancel frees the sublets / receipt lines (they come back in the billable list). 422 `STATE` → title.

### 3.4 Vendor bill exports (tab "Exports" on `/vendor-bills`)
- "Export approved bills" (`can('repair.vendor_bill.export')`): selection = ticked APPROVED rows, or "all approved at this depot" →
  `POST /vendor-bills/export { branchId?, vendorBillIds? }` → `VendorBillExportDto { batchRef, billCount, totalAmount, billNos[] }`. Show
  the batch, then the download.
- Download: format picker from `GET /vendor-bills/export/fields` → `formats[]` (GENERIC, SAP_B1, CUSTOM); default = no `format` param (the
  tenant's `VENDOR_BILL_EXPORT_FORMAT`). `GET /vendor-bills/exports/{batchRef}?format=` — GENERIC / CUSTOM = CSV, SAP_B1 = **zip** (OPCH.csv
  + PCH1.csv): take the file name and type from `Content-Disposition` / `Content-Type`, not from the contract (GAP 19-3).
- Past batches: no list route (GAP 19-2). Meanwhile: the Exports tab reads the bill list `status=EXPORTED` (sorted `-billNo`), groups the
  rows by `exportBatchRef` (batch, bills, total, `exportedAt`), each with the download. Say "batches of the bills shown".
- Settings `VENDOR_BILL_EXPORT_FORMAT`, `VENDOR_BILL_EXPORT_LAYOUT`, `SAP_B1_ACCOUNT_CODE`, `SAP_B1_TAX_CODE` are edited on the settings
  page (prompt 27); the CUSTOM layout editor there lists `fields[]` from the same route.

## 4. Mock
- Fixtures: 60 POs over every status (with lines OPEN / CLOSED / CANCELLED, partial receipts, one in USD), 40 receipts (DRAFT / POSTED /
  REVERSED; the USD one with `proposedFxRate` 35.26 and, once posted, `fxRate`, `fxRateType` `BANK_BOT`, `fxRateDate`), 40 vendor bills over
  every status and match status, 2 export batches, 25 billable rows (sublets + receipt lines) for 3 vendors; 5 tax codes (VAT7 default,
  VAT0, EXEMPT…); 6 suppliers (one `supplierStatus` BLOCKED).
- Routes: every route of §3 + audit routes + PO PDF (`application/pdf`, a 1-page fixture) + export file (CSV text; SAP_B1 → `application/zip`).
- Rules: PO submit → PENDING_APPROVAL when total ≥ 50,000 (mock policy), else APPROVED; approve by the maker → 403 maker-checker title;
  wrong status → 422 `STATE`; receipt post updates PO `qtyReceived` / status (PARTIAL / RECEIVED) and prompt 18's stock + ledger; direct
  receipt above the mock limit 5,000 → 422 `STATE`; reverse of a receipt whose stock was issued → 422; vendor bill save re-matches with a
  2 % tolerance (`VENDOR_BILL_MATCH_TOLERANCE_PCT`); duplicate vendor invoice no. per vendor → 409 `duplicate`; billable list excludes
  lines on a live bill; stale rowVersion → 409 `concurrency_conflict`; `depotmgr` writing at another depot → 403.

## 5. Tests and acceptance
**Tests (vitest):**
1. Contract: mock answers conform (`PurchaseOrderDto`, `PurchaseOrderListItemDto`, `GoodsReceiptDto`, `VendorBillDto`, `VendorBillableDto`,
   `VendorBillExportDto`, `VendorBillExportFieldsDto`, Platform `SupplierResponse`, `TaxCodeResponse`).
2. Status → actions maps for PO, receipt, vendor bill match the tables (every enum value covered).
3. Receive-against-PO pre-fill: qty to come = ordered − received; rows with 0 left out of the body.
4. Bill line picker: ticked billable rows become lines with the right source id; OTHER needs a description.
5. Export grouping by `exportBatchRef`.

**Acceptance — mock mode:**
1. As `owner`: New PO (2 lines, one price left empty) → totals after save → Submit → (≥ 50,000) Pending approval → Approve → 403
   maker-checker title. Switch to `manager` → Approve → APPROVED → Print opens the PDF → Mark sent.
2. Receive against it: 1st receipt part qty → Post → PO PARTIAL, stock up in prompt 18's stock page; 2nd receipt rest → RECEIVED.
3. USD PO receipt: post dialog shows the proposed rate; posted receipt shows the kept rate.
4. Reverse the 1st receipt → REVERSED; try a direct receipt above the limit → the 422 text with a "New PO" link.
5. Key a vendor bill for the supplier: pick the posted receipt line, bill 2 % above → WITHIN_TOLERANCE / MATCHED → Submit → APPROVED;
   another at +10 % → VARIANCE → PENDING_APPROVAL → approve as `manager`. Export both (SAP_B1) → zip downloads; Exports tab shows the batch.
**Against the real API** (SCT-TEST, owner login per RESULT_01): steps 1–2 and 5 (GENERIC) at one depot; check the receipt line shows
"Billed on VBL-…". If the APIs do not run: "real API not checked".

## 6. Out of scope / later
- E-mail of the PO to the supplier (decision #35; Notification later). Supplier master edits: master-data admin (#13).
- Vendor rate cards and quantity bands: prompt 22. Work-order sublets (the source of SUBLET lines): prompt 13.
- Export settings editor: prompt 27 (settings).

## 7. Backend gaps found
| Id | Route / field | What is missing | Page meanwhile |
|---|---|---|---|
| GAP 19-1 | `PurchaseOrderListItemDto`, `PurchaseOrderDto`, `GoodsReceiptDto`, `VendorBillDto`, `VendorBillableDto` | No `supplierName` / `vendorName`, no `storeCode` (G-M13B-01 / -08) | Cache supplier names (Platform) and stores per id |
| GAP 19-2 | `GET /api/repair/vendor-bills/exports` | No list of past export batches (batchRef, exportedAt, billCount, totalAmount) — G-M13B-11 still open | Group `status=EXPORTED` bills by `exportBatchRef` |
| GAP 19-3 | `GET /vendor-bills/exports/{batchRef}` | Documented as `text/csv` only; `format=SAP_B1` answers a zip | Trust the response headers |
| GAP 19-4 | `GET /parts/purchase-orders/{id}` | No list of the PO's approval levels / who may approve (the policy level is only in the 403 text) | Show Approve to holders of `repair.purchase.approve`; show the 403 title |
| GAP 19-5 | `PurchaseOrderDto.approvedBy`, `StockDocumentDto.approvedBy`, `VendorBillDto.approvedBy` | Ids only, no `approvedByName` (batch 6 added names elsewhere) | Show "Approved {date}" without the name |
