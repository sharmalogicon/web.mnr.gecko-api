# UI prompt 32 — backend batch 14: billing (2026-12-21)

Backend: worktree `platform`, branch `feat/repair-p0`, local only (not deployed): rebuild and restart the API (Repair and Revenue changed).
Everything is additive. **The OpenAPI is the contract**; where this file disagrees, the OpenAPI wins: say so in the result.
Contracts: `repair-api.json` refreshed 2026-12-21. The two Revenue routes (`fx`, credit-note PDF) are in the Platform API of `feat/repair-p0`; `platform-api.json` here comes from a newer branch and was not replaced, so trust this table for them until it is re-exported.
Builds on prompt 20 (billing): replace the workarounds it describes.

| Gap | Backend change | What the UI does |
|---|---|---|
| 20-1 | `GET /api/revenue/container-repair/invoices/{id}` and the credit-note record have `fx` = `{ fxRate, rateType, rateDate, baseCurrencyCode, baseSubtotalAmount, baseTaxAmount, baseTotalAmount }`; `null` on a base-currency (THB) document. A credit note shows its invoice's rate | On a foreign-currency invoice / credit note: "Rate {fxRate} ({rateType}, {rateDate})" and a THB column (subtotal, VAT, total). Drop the "printed on the PDF" note |
| 20-2 | `GET /api/revenue/container-repair/credit-notes/{creditNoteId}/pdf?language=EN\|TH\|BOTH` (right `revenue.charge.view` at the branch); 404 when not found or not on an M&R invoice | "Print" on every credit note, also outside the release page |
| 20-3 | Done in batch 9 (prompt 28): depot users read their depot's billing mode | — |
| 20-4 | `ChargeReleaseDto.requiresApproval` (boolean, true on a DRAFT release), `approvalPermission`, `approvalLevel` (null when no CHARGE_RELEASE policy applies). `approvalNeeded` stays as the readable text | Badge "Waiting for approval" on `requiresApproval`; "needs {approvalPermission}" (level when present). Approve only for holders of that right |
| 20-5 | M&R invoice PDF documented as `application/pdf`; 404 documented on the invoice and its PDF | Nothing to change; handle 404 as "not found" |
| 20-6 | `ChargeReleaseLineDto.invoiceId` beside `invoiceNo` | Link the invoice number straight to the invoice page; drop the `/credits` lookup |

Owner question still open (prompt 20): show `open` / `overdue` / `openAmount` now? Until answered, keep them hidden.
