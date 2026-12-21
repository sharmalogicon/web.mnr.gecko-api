# UI prompt 35 — backend batch 17: settings and dashboard (prompts 26–27) (2026-12-21)

Backend: worktree `platform`, branch `feat/repair-p0`, local only (not deployed): rebuild and restart the APIs (Repair, Identity and Notification
changed — the Identity and Notification routes are served by the platform host). Everything is additive: nothing the UI sends today is refused.
**The OpenAPI is the contract**; where this file disagrees, the OpenAPI wins: say so in the result.
`openapi/repair-api.json` is refreshed (it also carries batch 16). `openapi/platform-api.json` is NOT: the docs copy comes from a newer
branch, so 26-2 (`UpdateUserRequest.updatedAt`) and 26-4 (typed provider catalogue) are described here until that file is re-exported.

## Settings, users, integration (prompt 26)

| Gap | Backend change | What the UI does |
|---|---|---|
| 26-1 | Not in this batch: API keys are after go-live (owner 2026-12-16) | Keep "The client secret is issued by Gecko support" |
| 26-2 | `PUT /api/users/{userId}` `UpdateUserRequest` takes an optional `updatedAt` (the user's `updatedAt` as `GET /api/users/{id}` returned it). Sent and the user was changed since → 409 problem `code: concurrency_conflict` ("The user was changed by someone else meanwhile …"); left out = last write wins, as before. The 409 is declared | Send `updatedAt` from the user you loaded on every profile save; on 409 show the server's text with "Reload" (re-GET, keep nothing typed). Keep the new `updatedAt` from the answer for the next save |
| 26-3 | No new field, by design: `NumberSeriesDto.includeBranchCode` is documented as **always equal to `countPerBranch`** and set through it (two branches counting on their own without their code printed would print the same number) | Keep `includeBranchCode` read-only; next to the `countPerBranch` switch say "Also prints the depot code". Drop `// GAP 26-3` |
| 26-4 | `GET /api/notification/providers/catalog` is typed: `{ [channel: "EMAIL" \| "LINE" \| "SMS"]: ProviderSpec[] }`, `ProviderSpec { code, label, implemented, fields: ProviderField[], notes? }`, `ProviderField { name, label, kind, required, options?, default?, help?, maxLength?, requiredWhen? }`, `kind` enum text, number, boolean, select, email, url, secret (`secret` = write-only) | Use the generated types for the provider form instead of the untyped read; draw each field by `kind` (`select` → `options`; `requiredWhen` "field=VALUE" = required only then) |
| 26-5 | `SettingCatalogueItem` gains `allowEmpty`, `isTimeOfDay`, `isRoleList` (all bool, default false). `isTimeOfDay`: AFTER_HOURS_END, AFTER_HOURS_START, TEST_DUE_ALERT_HOUR, WORK_DAY_END, WORK_DAY_START (a test keeps this list). `allowEmpty`: the charge-code settings, the four time-of-day codes other than TEST_DUE_ALERT_HOUR, TEST_DUE_ALERT_ROLES, every e-mail list, and the other settings where empty switches the feature off. `isRoleList`: TEST_DUE_ALERT_ROLES | Delete the hard-coded constant (`// GAP 26-2: catalogue has no isTimeOfDay / allowEmpty`): `isTimeOfDay` → the `HH:mm` input; `allowEmpty` → the input may be cleared (send `""`); `isRoleList` → the role multi-select + free entry. Keep the hints |

## Dashboard, reports, audit (prompt 27)

| Gap | Backend change | What the UI does |
|---|---|---|
| 27-1 | Done in batch 9 (audit filters declared) | — |
| 27-2 | `APPROVAL_AGING` rows carry `estimateId` as the **first** column. `ReportColumnDto.type` is now an enum: string, number, money, currency, date, datetime, bool, **id**. An `id` column is a record id for links: the JSON has it, the files (csv / xlsx / pdf) leave it out. `waitingSince` / `ageHours` were already there | Report viewer: never show an `id` column; in APPROVAL_AGING make each row a link to the estimate page (prompt 12) by `estimateId`. Pending-approvals widget: list from `/reports/APPROVAL_AGING?status=PENDING_INTERNAL` (age from `waitingSince`, link by `estimateId`) instead of `/estimates` + `estimateDate`. Drop `// GAP 27-2` |
| 27-3 | `CASE_ACTIVITY_DAILY`'s `status` parameter is now `type: "enum"`, label "Event", `options` = every case event type, in this order: OPENED, STATUS_CHANGED, COMPLETED, CLOSED, CANCELLED, REOPENED, PRIORITY_CHANGED, NOTE, WORK_REQUESTED, SURVEYED, ESTIMATE_CREATED, ESTIMATE_SUBMITTED, ESTIMATE_APPROVED, ESTIMATE_PARTIALLY_APPROVED, ESTIMATE_REJECTED, ESTIMATE_EXPIRED, WORK_ORDER_CREATED, CLEANING_ORDERED, CLEANING_CERTIFIED, PTI_ORDERED, PTI_COMPLETED, MODIFICATION_PROPOSED, MODIFICATION_CERTIFIED. (An approval that moves the case is STATUS_CHANGED, not ESTIMATE_APPROVED.) A test checks every event of the last year is in the list | Trend legend and the report form: label map for these codes (English + Thai) with a raw-code fallback for an unknown one; the form draws the `enum` select from `options` |
| 27-4 | `ReportParameterDto.default` of a period report's `from` / `to` is now a **date** (`yyyy-MM-dd`): the first day of this month / today, on the depot's day (`GET /api/repair/reports?branchId=` = that depot; without it the latest of the caller's depots). The words moved to the new `defaultHint` ("first day of this month", "today"). `format` (`json`) and `days` (`90`) defaults unchanged. `GET /reports` takes `?branchId=` (403 outside the caller's depots) | Prefill `from` / `to` with `default`; show `defaultHint` as the field's help. Re-read the library when the header depot changes (or ignore the difference: the server applies the same rule when the field is left empty) |
| 27-5 | `RecentActivityDto.containerNo` (string?): the box of the record (case, estimate, work order, survey, modification, PTI job, cleaning job, incident, billable item, unit test), or of its case for a line under a case; null for setup lines (series, settings, reports …) or a record the caller's depots cannot see | Show `containerNo` beside the record ref (monospace); click → the case / record page as today |

## Not changed

- G-M13-02 overtime flag (labour lines): still open, next batch.
- The upload form / query `ownerType` of attachments stay plain strings in the document (batch 16 note).
