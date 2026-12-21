# UI prompt 33 — backend batch 15: owner answers 1 + 2, tariff (prompts 21–23) (2026-12-21)

Backend: worktree `platform`, branch `feat/repair-p0`, local only (not deployed): rebuild and restart the API (Repair and the Platform API changed).
Everything is additive except two status codes (201 on create, see 22-4 / 23-2: treat any 2xx as success, as the prompts already say).
**The OpenAPI is the contract**; where this file disagrees, the OpenAPI wins: say so in the result.
`repair-api.json` refreshed 2026-12-21. The Revenue routes below are in the Platform API of `feat/repair-p0`; `platform-api.json` here comes
from a newer branch and was not replaced, so trust this table for them until it is re-exported.

## Owner answers 2026-12-21

| # | Answer | Backend | What the UI does |
|---|---|---|---|
| 1 | Show open / overdue / openAmount on Repair billing | Already returned (batch 8) | Un-hide `open`, `overdue`, `openAmount` (prompt 20 hid them): overdue badge red, open amount in the money column |
| 2 | "Recent activity" visible to all Repair users | `GET /api/repair/dashboard/activity` now opens to ANY Repair view right (cleaning-only, PTI-only, parts-only, purchasing, incidents ...) and `repair.setup.manage` | Show the panel to every Repair user (drop prompt 27's hide); keep the 403 fallback for non-Repair users |
| 3 | CRITICAL incident alert by e-mail only: fine for go-live | — | Nothing |
| 4 | Freight DG lookup: ignore for now | — | Nothing |
| 5 | CSC next-examination rule confirmed | — | Nothing |

## Tariff (prompt 21) — Platform API (Revenue)

| Gap | Backend change | What the UI does |
|---|---|---|
| 21-1 | `GET /api/revenue/tariffs` new `branchId` (that depot's tariffs + all-depot ones; `branchOnly=true` = its own only) and `lifecycle` (DRAFT, PENDING, REJECTED, WITHDRAWN, SCHEDULED, ACTIVE, EXPIRED, SUPERSEDED; today at the depot named, else the tenant's); unknown lifecycle = 400 | Move the depot and "live only" (`lifecycle=ACTIVE`) filters to the server; drop the client-side filtering |
| 21-2 | `partyCodes=A,B,C` (≤ 200) = tariffs naming any of them | Kind filter: read `GET /api/repair/owner-profiles?ownerKind=LESSOR` (23-3), then one tariff call with their codes |
| 21-3 | Enums published on `ScheduleResponse` (`scheduleType`, `status`, `lifecycle`), rates (`rateKind`, `equipmentCategory`, `sizeFt`, `timeBand`, `tierBasis`), surcharges (`triggerCode`, `calcMethod`, `percentBase`, `flatPer`), discounts (`calcMethod`, `percentBase`), contacts (`contactRole`), copy `scheduleType` | Replace the two hand-written lists marked GAP 21-3 with the generated types |
| 21-4 | Create already numbered a REPAIR tariff without `scheduleNo` (RT-[branch-]YYMM-nnnn); now **copy** does too (`scheduleNo` optional) | Number optional on New and Copy ("leave empty to number it") |
| 21-5 | `ScheduleResponse.createdBy`, `createdByName`, `submittedBy`, `submittedByName`, `approvedByName` (on list, get, every write, copy, end) | Show maker / submitted by / approved by; hide Approve for the maker (server still refuses) |
| 21-6 | PUT rates / surcharges / discounts and POST surcharges/from-library answer the tariff's new rowVersion in the **`X-Row-Version`** response header (declared in the OpenAPI) | Take the next rowVersion from the header; drop the extra GET between save steps |
| 21-7 | Done in batch 9 (prompt 28) | — |
| 21-8 | 404 / 409 declared on every `/container-repair-tariffs/*` route and the library; library DELETE answers 204 (declared) and takes `?rowVersion=` (409 when it changed meanwhile) | Send the entry's rowVersion on delete; map 409 to "changed by someone else — reload" |
| 21-9 | `GET /api/repair/setup/labor-cost-rates` reads with `repair.setup.manage` OR `repair.vendor_rate.view`; a depot-only holder sees its depots' rates + the tenant rates (another depot's `branchId` = 403) | Simulator shows in-house cost to vendor-rate viewers too; keep the 403 fallback |

Not done in 21-9: the price check still takes no vendor / in-house cost — the simulator keeps joining the three calls.

## Vendor rate cards (prompt 22) — Repair API

| Gap | Backend change | What the UI does |
|---|---|---|
| 22-1 | `POST /vendor-rate-cards/{id}/copy` body `{ effectiveFrom, effectiveTo?, cardName?, vendorPartyCode?, branchId?, allDepots?, currencyCode?, vendorQuoteRef? }` (defaults = the source's) → 201 new DRAFT, new number, every row and band | "Copy / revise" on any card: dialog with from date (+ optional new name, vendor, depot); open the new DRAFT |
| 22-2 | `DELETE /vendor-rate-cards/{id}?rowVersion=` → 204 on a DRAFT (with its rows); past DRAFT → 422 `STATE` | "Delete" on DRAFT; "Cancel card" (reason) stays for the others |
| 22-3 | `status` = `EXPIRED` when APPROVED and ended before today (worked out on reading, never stored). List `status=EXPIRED` = those; `status=APPROVED` = approved and not ended | Use the server status; drop the `inForce` work-around for the badge |
| 22-4 | Create and copy answer **201** (`Location` header) | Nothing if any 2xx is already accepted |
| 22-5 | Kept as is: Repair state errors are 422 `STATE`, Revenue tariffs 409 (changing either would break built screens) | Keep the two error paths apart |

## Owner profiles (prompt 23) — Repair API

| Gap | Backend change | What the UI does |
|---|---|---|
| 23-1 | `GET /owner-profiles/{id}/audit` (`RepairAuditResponse`: CREATED / CHANGED / REMOVED with fields changed; also after removal); right `repair.estimate.view` at the depot | Add the History tab |
| 23-2 | Create answers **201** (`Location`) | Nothing if any 2xx is accepted |
| 23-3 | List filters `ownerKind=LINER\|LESSOR\|OTHER` (else 400), `ownerPartyCodes=A,B,C` (≤ 200), `q=` (part of the owner code) | Kind filter on the server; contract detail reads its owner by code |

## Acceptance (real API, SCT-TEST)

1. A cleaning-only user sees Recent activity; a gate-only (non-Repair) user still gets 403.
2. Billing shows open / overdue / open amount.
3. Tariff list: depot filter, `lifecycle=ACTIVE`, kind = LESSOR — all from the server; header shows maker / approver names.
4. Save rates, then surcharges, without a GET in between (header rowVersion).
5. Copy a tariff with no number → RT-… DRAFT. Delete a library surcharge with a stale rowVersion → 409 message.
6. Vendor card: copy → new DRAFT with the rows; delete it; an ended approved card shows EXPIRED.
7. Owner profile History tab lists created and changed.

Write `RESULT_33_BACKEND_BATCH_15.md` as prompt 11 §4 says.
