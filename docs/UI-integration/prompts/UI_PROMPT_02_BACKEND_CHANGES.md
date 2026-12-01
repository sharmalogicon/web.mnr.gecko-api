# UI prompt 02 — backend changes after the foundation

Written 2026-12-01 for the UI session (repo `web.mnr.gecko-api`). Run it **before** the first page batch. Contract: the new OpenAPI export in
`D:\SHARMA\PROJECT\gecko\agent-work\repair\` (the latest `repair-api*.json`, named in step 1). Foundation result: `RESULT_01_FOUNDATION.md`.

## Task

Bring the foundation up to the backend of 2026-12-01. **Do not wire business pages.** Same rules as prompt 01: work only in `src/`, `scripts/`, `package.json`, the
lock file and the copied `docs/UI-integration/openapi/` files; follow `CLAUDE.md`; if this prompt and the OpenAPI disagree the OpenAPI wins; role-based access stays
off with its seam; do not commit. Baseline: tsc clean, vitest 129, check:design 0.

1. **Contract.** Copy `repair-api.release.json` from `D:\SHARMA\PROJECT\gecko\agent-work\repair\` over `docs/UI-integration/openapi/repair-api.json`, run
   `npm run api:types`, repair what no longer compiles. Enums are typed now (246): replace hand-written status / priority lists by the generated types where one exists.
2. **Errors.** 409 always by `code`: `concurrency_conflict` (Reload, keep what was typed), `duplicate`, the service's own codes, or none (a rule). 401 / 403 / 404 / 409 / 422
   are documented: type the error handling from the contract. 422 carries `STATE`, `SHORT`, `TRANSITION` (a few carry no code). Remove the remaining `GAP B-01` marks.
3. **Sorting.** The 24 paged lists take `sort=field` or `sort=-field`, one field, names in each operation's summary; an unknown field is 400. Switch click-to-sort of
   `DataTable` on in server mode, one column; remove `GAP G-M00-25`. No sort = the list's own order.
4. **Filters.** `/intake/visits`: `ownerPartyCode`, `conditionCode`, `hasHolds`.
5. **DELETE** answers 204 without a body (except `DELETE /surveys/{id}/damages/{id}`: 200 with the survey).
6. **Downloads** have content types (PDF, CSV, XLSX) in the contract: use them for the file name and type.
7. **Mock.** Same answers: `sort`, the three filters, 409 codes, 422 codes, 204. The contract tests check them.

## For the page batches (note them in the area's gap file reading list, build nothing now)

| Area | Change |
|---|---|
| Tariff | An APPROVED REPAIR tariff effective today or later is edited in place: `PUT …/rates` and `…/surcharges` with `rowVersion` and `reason` (5–500). An earlier one needs a new version |
| Tariff simulator, estimates | A contract without a row takes the standard price: quote line `priceSource` CONTRACT / STANDARD and `scheduleNo`; estimate line `isStandardPrice` (show a small "Standard" mark) |
| Estimates | Sending to a PDF_EMAIL owner really e-mails the PDF: say so in the confirmation and show the addresses. The PDF prints the damage map |
| Damage marks | `ownerType` also `ESTIMATE_LINE` on a DRAFT estimate (else 422 `STATE`) |
| Surveys | The survey PDF prints the damage map |
| Work orders | `POST /work-orders/{id}/write-backs/{writeBackId}/retry` for a FAILED Gecko TOS report (422 `STATE` with the reason otherwise) |
| EDI replies | `EdiApplyResult.taken`: replies someone else handled during the run |
| Billing | `GET /charges/releases/{id}/credits`; `…/invoices/{invoiceId}/invoice.pdf`; `…/credit-notes/{creditNoteId}/credit-note.pdf` (`language=EN|TH|BOTH`) |
| Charge codes | REPAIR, WASHING, PTI, EMERGENCY exist for SCT, SSS and SCT-TEST |

## Done means

`npx tsc --noEmit`, `npm test`, `npm run lint` (new findings only), `npm run build` with the mock variable `1` and `0`. Click through in mock mode as `owner`: every page
that opened before still opens. Write `docs/UI-integration/prompts/RESULT_02_BACKEND_CHANGES.md`: what changed per step, the commands with their output, what was not
done, new backend gaps. If the local APIs run, check sign-in, reload, search and one sorted list against them; else write "real API not checked".
