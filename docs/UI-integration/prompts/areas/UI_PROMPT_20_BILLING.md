# UI prompt 20 — Billing: to bill, releases, M&R invoices, credit notes, FX

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Goal: `/billing` follows the API's flow — Repair **billable items** →
**releases** (with A3 approval) → Revenue **M&R invoices** (issued at once, PDF, e-mail) → **credit notes**. Payments are not in Gecko.

Order: area prompt 20 of 12–27 (after 19, before 21 tariff).
Depends on: prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules) (and prompts 02–10). Case / work-order links need prompts 12–13.

Same rules as prompt 11 §2. Two contracts: Repair `repair-api.json` (digest "Repair — charges") and Platform `platform-api.json` (digest
"Revenue — container M&R invoices", "Revenue — credit notes", "Master data — parties"). Gap rows: `gaps/10-billing.md` (G-M10-xx; many fixed
since 28 Nov, see §7). Owner decisions: **#9** (tabs To bill · Releases · To invoice · Invoices · Credit notes; CHARGE_EXPORT depots see the
first two; payments / overdue dropped for phase 1), **#34** (M&R invoice PDF + `dueDate` now; e-mail later — batch 8 built the send route,
so it is wired; "credited" on the billable item), **A3** (`CHARGE_RELEASE` approval). Behaviour notes: prompt 05 row 3, prompt 06 row 1,
prompt 07 rows 3–4, prompt 08 row 3, prompt 09 rows 15–16.

## 1. Scope

### Pages to change
| Page | Change |
|---|---|
| `src/app/billing/page.tsx` | Becomes the tab page (`?tab=to-bill|releases|to-invoice|invoices|credit-notes`). Seed `Invoice` rows, "฿" strings, Draft / Paid / Overdue statuses, stats Revenue / Pending / Overdue go |
| `src/app/billing/[id]/page.tsx` (+ `InvoiceDetail.module.css`) | The Revenue M&R invoice by `invoiceId` (guid): lines per container, credited, PDF, Send, Credit note |
| `src/lib/repos/billing.ts` | Replaced by `src/lib/repos/http/charges.ts` (Repair) and `src/lib/repos/http/mr-invoices.ts` (Revenue) |
| `src/lib/auth/nav.ts` | Menu "Billing" (drop "& Payments"); route rows for the new pages |

### Pages to add
| Route | What |
|---|---|
| `/billing/releases/[id]` | One release: lines with Revenue status, invoice no., credited; Revenue invoices and credit notes of it with PDFs; CSV |
| `/billing/credit-notes/[id]` | One credit note: lines, cancel |

### Dropped
- Payments, "Record payment", "Amount paid", "Balance due", Paid / Overdue statuses and the Overdue tile (decision #9, G-M10-16).
- "Edit" invoice (G-M10-14: an issued invoice never changes — credit note instead). "New invoice" → `/billing/new` (G-M10-12: the To invoice tab).
- "Send reminder" (G-M10-24). The single "Equipment" field on the invoice (a line column now). "storage" in the page title (G-M10-33):
  "Customer billing for repair, cleaning, PTI, surveys and call-outs".
- Nearest-id suggestion on not-found (G-M10-17).

## 2. Permission seam, depot scope, billing mode
| Code | Where |
|---|---|
| `repair.charge.view` | Billing menu, To bill, Releases, release detail, CSV, credits, release PDFs |
| `repair.charge.release` | Hold / Unhold / Cancel item, Release |
| approve / reject a release | the `CHARGE_RELEASE` policy level's permission (server decides; show the buttons to `can('repair.charge.release')` and show a 403 `title` as returned) |
| `platformCan('revenue.charge.view')` | To invoice, Invoices, Credit notes tabs, invoice and credit-note pages |
| `platformCan('revenue.invoice.issue')` | Issue invoice, Send, Issue / cancel credit note |

Depot: every list sends the header depot as `branchId` (Repair and Revenue). Revenue answers 403 "Outside your branches" for another depot.
**Billing mode** of the depot: `GET /api/repair/setup/depot-profiles` → `billingMode` per `branchId` (GECKO_REVENUE / CHARGE_EXPORT). A depot
on CHARGE_EXPORT shows only To bill and Releases. With "All depots", show all five tabs. That route is tenant-wide setup: a depot-only user
gets 403 → then decide by the user's Revenue right (`platformCan('revenue.charge.view')`) and show all five (GAP 20-3).
Tab permissions: a tab the user may not open is hidden; with none left show the "no permission" state.

## 3. Pages

### 3.1 Tab "To bill" — Repair billable items
- **Data** `GET /api/repair/charges/items` paged: `status` (default READY; chips READY · HELD · RELEASED · CANCELLED), `billToPartyCode`
  (customer picker: Platform `GET /api/master/parties?search=&role=CUSTOMER`), `containerNo`, `repairCaseId`, `branchId`, `sort` ∈ `caseNo|
  containerNo|sourceRef|billToPartyCode|chargeCode|amount|readyAt|status`.
- **Columns** (`BillableItemDto`): case `caseNo` (→ case page), `containerNo`, source (`sourceType` label + `sourceRef`; SERVICE with
  `readyReason` WORK_START = "After-hours (work start)" linking to the work order — prompt 07 row 3), bill-to `billToPartyCode`,
  `responsibility`, `chargeCode`, `description`, `quantity` `uomCode`, `unitRate`, `amount` `currencyCode` (negative = discount: red with a
  minus), `authorisationNo`, ready `readyAt` + `readyReason` (ON_APPROVAL / ON_COMPLETION / MANUAL / WORK_START), status, `holdReason`,
  **Credited** `creditedAmount` and **Open** = `amount − creditedAmount` when credited (decision #34, prompt 06 row 1).
- **Cards** (from this list, `includeTotal`): READY count + Σ amount of the page per currency, HELD count. Label sums "on this page" unless
  all rows are loaded.
- **Row actions** (`ChargeItemActionRequest { rowVersion, reason? }` → the updated item):

| Status | Actions |
|---|---|
| READY | Hold `POST /charges/items/{id}/hold` (reason) · Cancel `/cancel` (reason) · tick for Release |
| HELD | Unhold `/unhold` (refused while the item waits in a release for approval → 422: show its title, "waiting for approval in {release}") · Cancel |
| RELEASED | Cancel (cancelled in Revenue too unless invoiced → 422 title: "issue a credit note") |
| CANCELLED | none (`cancelReason` shown) |

- **Release** (ticked READY items, or "Release all READY for this customer"): dialog with depot, bill-to, item count, total per currency,
  remarks → `POST /api/repair/charges/release { branchId, billToPartyCode?, itemIds?, remarks? }` → `ChargeReleaseDto[]` (one per depot,
  bill-to and currency). Show each `releaseNo` and status; a DRAFT one with `approvalNeeded` set = "Waiting for approval" (prompt 05 row 3).
  409 "discounts exceed charges" (prompt 07 row 4) → show the title + hint "release the discount with the work it reduces".
- Where items come from: a hint line "Items appear when an estimate is approved / work is completed (owner's billing trigger); 'Bill now' is
  on the estimate" (`POST /estimates/{id}/charges/ready` belongs to prompt 12).

### 3.2 Tab "Releases"
- **Data** `GET /api/repair/charges/releases` paged: `status`, `billToPartyCode`, `branchId`, `sort` ∈ `releaseNo|billingMode|billToPartyCode|
  lineCount|totalAmount|status|releasedAt|acceptedAt`. Status chips: DRAFT ("Waiting for approval") · SENT · ACCEPTED · EXPORTED · FAILED ·
  CANCELLED.
- **Columns** (`ChargeReleaseDto`): `releaseNo` (→ `/billing/releases/{chargeReleaseId}`), `billingMode`, bill-to, `currencyCode`,
  `lineCount`, `totalAmount`, status, `releasedAt`, `acceptedAt`, `revenueBatchRef`, `errorText` (FAILED: "its items are READY again —
  release again"), `remarks`.
- **Actions on DRAFT** (A3): Approve `POST /charges/releases/{id}/approve` `ChargeReleaseDecisionRequest { reason? }` → delivered like any
  release (SENT / EXPORTED…); Reject `/reject` with reason (required in the dialog) → CANCELLED, items READY again. 403 → the title
  (policy permission or maker-checker). 422 `STATE` → title. No `rowVersion` on these two (contract).

### 3.3 `/billing/releases/[id]`
- `GET /api/repair/charges/releases/{id}` → `ChargeReleaseDetailDto { release, lines[] }`. `useShellTitle(releaseNo)`. Header = the release
  fields above. Lines: `lineNo`, `containerNo`, source `sourceType` `sourceRef`, `chargeCode`, `description`, `quantity` `uomCode`,
  `unitRate`, `amount`, `authorisationNo`, Revenue `revenueStatus`, `invoiceNo`, `creditedAmount`.
- **Invoices and credits** card (GECKO_REVENUE releases): `GET /charges/releases/{id}/credits` → `ContainerRepairCredits`: per invoice
  `invoiceNo` (→ `/billing/{invoiceId}`), status, `totalAmount`, `creditedAmount`, and its credit notes (`creditNoteNo` → `/billing/credit-notes/
  {creditNoteId}`, status, reason, `issuedAt`, totals); per line `creditedAmount`. PDFs here: invoice `GET /charges/releases/{id}/invoices/
  {invoiceId}/invoice.pdf?language=` and credit note `…/credit-notes/{creditNoteId}/credit-note.pdf?language=` (EN · TH · BOTH, default BOTH).
- "Download CSV" `GET /charges/releases/{id}/csv` (text/csv) — for CHARGE_EXPORT depots the release is what the customer's ERP bills.
- DRAFT: Approve / Reject as 3.2.

### 3.4 Tab "To invoice" — Revenue invoiceable (GECKO_REVENUE only)
- `GET /api/revenue/container-repair/invoiceable?branchId=` → `ContainerRepairInvoiceableDto[]`: one row per depot, payer, currency —
  `payerName` (`payerPartyCode`), `currencyCode`, `lines`, `containers`, `amount`, `taxAmount`, `oldestPricedAt` (age in days).
- "Invoice" on a row → dialog: READY lines `GET /api/revenue/container-repair/charges?branchId=&payerPartyCode=&status=READY` (paged,
  `listAll`) grouped by `releaseNo`: `containerNo`, `caseNo`, `chargeCode` `chargeName`, `quantity`, `unitRate`, `amount`, `taxRate`,
  `taxAmount`, `authorisationNo`. Tick whole releases or single lines; invoice date (depot day; default today), remarks (≤ 500).
  → `POST /api/revenue/container-repair/invoices` `IssueContainerRepairInvoiceRequest { branchId, payerPartyCode, releaseIds? | chargeIds?,
  invoiceDate?, remarks? }` (neither = every READY line of the payer). The answer is the ISSUED invoice: open `/billing/{invoiceId}`.
- Errors (show them in the dialog; "Nothing was invoiced" is part of each):
  - 400 tax data incomplete: `errors.payerAddress`, `errors.payerTaxBranchCode` (5 digits, 00000 = head office), tax id → list them with a
    link to the customer in master data;
  - 404 "Some of these are not M&R lines of this payer at this branch"; 403 "Outside your branches";
  - 409 not READY / nothing to invoice / discounts more than charges / no branch profile / foreign currency not set up → title + detail;
  - 422 `FX_RATE_MISSING` (invoice in another currency with no THB rate for the day) → title.

### 3.5 Tab "Invoices" — Revenue M&R invoices
- **Data** `GET /api/revenue/container-repair/invoices` paged: `branchId`, `payerPartyCode`, `q` (invoice no., payer code / name, a line's
  container, case, release or authorisation no.), `from`, `to` (issue day, UTC+7, `yyyy-MM-dd`), `page`, `pageSize`. No `sort` (newest first).
- **Tiles** `GET /api/revenue/container-repair/invoices/summary` (same filters) → per currency: `invoices`, `totalAmount` (subtotal + tax),
  `creditedAmount`, net = total − credited; plus `voided` count when > 0. **Do not show `open` / `overdue`** (decision #9) — see §7 conflict.
- **Columns** (`ContainerRepairInvoiceDto`): `invoiceNo` (→ `/billing/{invoiceId}`), `payerName`, containers (first `lines[].containerNo` +
  "+N"), `issuedAt`, `dueDate`, `paymentTermCode`, `totalAmount` `currencyCode`, `creditedAmount`, status badge: ISSUED → "Issued", with
  credited > 0 "Part credited", credited ≥ total "Credited"; any other value (e.g. VOIDED) → grey raw badge.

### 3.6 `/billing/[id]` — invoice detail
- `GET /api/revenue/container-repair/invoices/{invoiceId}` → `ContainerRepairInvoiceDto`; 404 → not-found. `useShellTitle(invoiceNo)`.
- **Header:** `payerName`, subtitle "Invoice {invoiceNo} · issued {issuedAt} · due {dueDate} · term {paymentTermCode}". Bill-to from
  Platform `GET /api/master/parties/{payerPartyCode}` (name EN / local, tax id + branch no., address, e-mail).
- **Lines** (`ContainerRepairInvoiceLineDto`): `lineNo`, `containerNo`, `caseNo` (→ case) / `sourceRef`, `chargeCode` – `chargeName`,
  `authorisationNo`, `quantity`, `unitRate`, `amount`, `taxRate` %, `taxAmount`, `releaseNo`, `creditedAmount`. Negative lines = discount
  (red, minus).
- **Totals:** `subtotalAmount`, VAT label from the lines' `taxRate` (one rate → "VAT 7 %", several → "VAT"), `taxAmount` (rounded by Revenue —
  never recompute), `totalAmount`; metrics Total · Credited `creditedAmount` · Net (total − credited).
- **Foreign currency** (prompt 09 row 16): when `currencyCode` ≠ the depot currency show "THB equivalent and rate are printed on the PDF" —
  the DTO has no rate or base amounts (GAP 20-1). Do not compute a THB amount in the browser.
- **Actions:**
  - PDF: `GET /api/revenue/container-repair/invoices/{id}/pdf?language=EN|TH|BOTH` (language menu, default BOTH; new tab).
  - Send (`platformCan('revenue.invoice.issue')`, status ISSUED): dialog To (1–10 addresses, pre-filled with the party `email`), subject
    (≤ 200), message (≤ 2000), language → `POST …/invoices/{id}/send` `SendContainerRepairInvoiceRequest` → `ContainerRepairInvoiceSent`:
    show `status` (SENT / FAILED / QUEUED = "queued: no mail channel") and every `notAccepted` address. 409 when not ISSUED; 400 per field.
  - Credit note (3.7). Remarks shown from `remarks`.
- **Credit notes card:** `GET /api/revenue/credit-notes?source=REPAIR&invoiceId=` → `creditNoteNo` (→ `/billing/credit-notes/{id}`), status,
  reason, `issuedAt`, `totalAmount`.

### 3.7 Credit note — issue (dialog on the invoice)
- `GET /api/revenue/credit-notes/creditable/{invoiceId}` → `CreditableInvoiceDto` (`creditedTotal`, lines with `amount`, `credited`,
  `remaining`). Lines with a **negative `amount` (discounts) are shown read-only, never tickable** (prompt 08 row 3).
- Per tickable line an amount box (0 < amount ≤ `remaining`). Option "Credit everything" (no lines sent) with the text "Credits the net still
  open: {total − creditedTotal} {currency}". Reason (3–500, required), date (`creditNoteDate`, not future, not before the invoice), remarks.
- `POST /api/revenue/credit-notes` `IssueCreditNoteRequest { invoiceId, reason, lines?: [{ invoiceLineId, amount }], creditNoteDate?, remarks? }`
  → `CreditNoteDto` (numbered at once) → open it. 400 "discounts are not credited" / field errors; 409 above the net → show `detail`.

### 3.8 Tab "Credit notes" and `/billing/credit-notes/[id]`
- List `GET /api/revenue/credit-notes?source=REPAIR` paged: `branchId`, `payerPartyCode`, `status` (ISSUED / CANCELLED), `creditNoteNo`,
  `from`, `to`. Columns: `creditNoteNo`, `invoiceNo` (→ invoice), `payerName`, `reason`, `issuedAt`, `totalAmount` `currencyCode`, status.
- Detail `GET /api/revenue/credit-notes/{id}` → `CreditNoteDto`: header, lines (`containerNo`, `chargeCode` `chargeName`, `quantity`, `amount`,
  `taxRate`, `taxAmount`), `cancelledAt` / `cancelReason`. A foreign-currency note keeps the invoice's rate (printed only, GAP 20-1).
- Cancel (ISSUED, `platformCan('revenue.invoice.issue')`): reason 3–500 → `POST /api/revenue/credit-notes/{id}/cancel { reason, rowVersion }`
  ("its number stays used; its amounts are open again").
- PDF: there is no Revenue credit-note PDF route; the PDF exists only through the release (`/charges/releases/{releaseId}/credit-notes/{id}/
  credit-note.pdf`) and `CreditNoteDto` carries no release id (GAP 20-2). Show "Print from the release" with links to the releases of the
  invoice (from the release detail's credits card); hide the button here.

## 4. Mock
- Fixtures (2 depots: one GECKO_REVENUE, one CHARGE_EXPORT in `depot-profiles`): 80 billable items over every status / `sourceType` /
  `readyReason` (2 negative discount items, 3 credited); 30 releases over every status (2 DRAFT with `approvalNeeded`, 1 FAILED with
  `errorText`); Revenue: 40 READY M&R charges for 4 payers (one payer without a tax branch code), 25 ISSUED invoices (one USD, one with a
  discount line, 3 part-credited, 1 VOIDED), 8 credit notes (1 CANCELLED); parties with `email`, address, tax id.
- Routes: every route of §3, incl. both release PDFs, the invoice PDF (`application/pdf`), CSV (`text/csv`), summary, send.
- Rules: release groups by depot / bill-to / currency; a release whose total ≥ 100,000 (mock policy) stays DRAFT with its items HELD and
  `approvalNeeded` set; approve by the releaser → 403 maker-checker title; Unhold of such an item → 422; discounts > charges → 409;
  release at the CHARGE_EXPORT depot → EXPORTED, no Revenue lines; invoice issue moves the charges to INVOICED, payer without tax data →
  400 with `errors.payerTaxBranchCode`; credit note: negative line → 400, above net → 409, "everything" = net; cancel → CANCELLED and the
  amounts open again; invoice `creditedAmount`, item `creditedAmount` and `/credits` follow; send → SENT, an address ending `@invalid` →
  `notAccepted`; stale rowVersion → 409 `concurrency_conflict`; Revenue lists of another depot as `depotmgr` → 403.

## 5. Tests and acceptance
**Tests (vitest):**
1. Contract: mock answers conform (Repair `BillableItemDto`, `ChargeReleaseDto`, `ChargeReleaseDetailDto`, `ContainerRepairCredits`;
   Platform `ContainerRepairInvoiceableDto`, `ContainerRepairChargeDto`, `ContainerRepairInvoiceDto`, `ContainerRepairInvoiceSummary`,
   `ContainerRepairInvoiceSent`, `CreditNoteDto`, `CreditableInvoiceDto`).
2. Tabs by billing mode: CHARGE_EXPORT → 2 tabs; GECKO_REVENUE → 5; depot-profiles 403 → by Revenue right.
3. Item status → actions map; release status → actions map (every enum value covered).
4. Credit dialog: negative lines not tickable; amounts capped at `remaining`; "everything" sends no `lines`.
5. Invoice status label: Issued / Part credited / Credited / raw.

**Acceptance — mock mode (`owner`, then `manager`):**
1. GECKO_REVENUE depot: To bill → hold one item, unhold, release 3 items of one customer → SENT/ACCEPTED release listed; a big release →
   DRAFT "Waiting for approval"; approve as `owner` → 403 title; as `manager` → delivered.
2. To invoice → the customer row → tick the release → invoice issued → detail shows lines, due date, PDF opens (EN, TH, BOTH).
3. Send to two addresses (one `x@invalid`) → status FAILED, the bad address listed.
4. Credit note on 1 line (half) → invoice "Part credited", item in To bill shows Credited / Open; credit everything → net, "Credited".
   Cancel the first credit note → amounts open again.
5. Customer without a tax branch code → the 400 list in the invoice dialog. Switch to the CHARGE_EXPORT depot → only 2 tabs; release →
   EXPORTED; Download CSV.
**Against the real API** (SCT-TEST, owner login per RESULT_01): steps 1–2 and 4 at a GECKO_REVENUE depot (charge codes REPAIR, WASHING,
PTI, EMERGENCY exist for SCT-TEST, prompt 02); if no item is READY, approve an estimate in prompt 12's screen first. If the APIs do not
run: "real API not checked".

## 6. Out of scope / later
- Payments, overdue, reminders, balance due (decision #9). Invoice void (Revenue has `POST /api/revenue/invoices/{id}/void` for credit
  invoices; no owner decision for M&R — not offered).
- e-Tax. Discount / surcharge set-up: tariff prompt 21. "Bill now" on the estimate: prompt 12. Billing reports (`UNRELEASED_CHARGES`,
  `CHARGES_BY_CODE`, `WO_MARGIN*`): report viewer (link only).

## 7. Backend gaps found
| Id | Route / field | What is missing | Page meanwhile |
|---|---|---|---|
| GAP 20-1 | `ContainerRepairInvoiceDto`, `CreditNoteDto` | Prompt 09 row 16 says a foreign-currency invoice "carries its THB rate and base amounts", but neither DTO has them (the rate is stored in `billing.invoice_fx` and only printed on the PDF). Needed: `fxRate`, `fxRateType`, `fxRateDate`, `baseCurrencyCode`, `baseSubtotalAmount`, `baseTaxAmount`, `baseTotalAmount` | Note "printed on the PDF" |
| GAP 20-2 | `GET /api/revenue/credit-notes/{id}/pdf` (or `…/container-repair/credit-notes/{id}/pdf`) | No credit-note PDF outside the release route; `CreditNoteDto` has no release id | Print from the release page |
| GAP 20-3 | `GET /api/repair/setup/depot-profiles` | Tenant-wide setup (D8): a depot user cannot read its depot's `billingMode`, which decides the tabs. Needs a depot-scoped read (e.g. `billingMode` on `/api/repair/access` or a per-depot profile read for `repair.charge.view`) | Fall back to the Revenue right |
| GAP 20-4 | `ChargeReleaseDto.approvalNeeded` | Typed `string \| null` (prompt 05 said `true`); meaning of the text not documented | Treat non-null as "waiting for approval", show the text |
| GAP 20-5 | `GET /api/revenue/container-repair/invoices/{id}/pdf` | Success documented with no content type (Repair's release PDFs say `application/pdf`); no 404 documented on it or on `GET …/invoices/{id}` | Trust the response headers |
| GAP 20-6 | `ChargeReleaseLineDto` | Has `invoiceNo` but no `invoiceId` (G-M10-30 still open) | Link via the `/credits` card, which has `invoiceId` |

**Decision vs contract:** decision #9 drops overdue, but the batch-8 summary returns `open` / `overdue` and the invoice `openAmount`
(computed from `dueDate`, without payments). This prompt follows the decision (not shown); ask the owner whether to show them now that the
API offers them.
