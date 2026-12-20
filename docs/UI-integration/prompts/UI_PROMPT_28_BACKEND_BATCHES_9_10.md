# UI prompt 28 — backend batches 9 and 10 (2026-12-20)

Backend: worktree `platform`, branch `feat/repair-p0`, local only (not deployed): rebuild and restart the Repair API first.
Everything is additive. **The OpenAPI is the contract**; where this file disagrees, the OpenAPI wins: say so in the result.
Contract, digest: refreshed 2026-12-20 in `docs/UI-integration/openapi`.
Root: `/api/repair`. Every new name is null when the user no longer exists: show "—", never the id.

| Gap | Backend change | What the UI does |
|---|---|---|
| G-M13-01 | `GET /work-orders/my-tasks` rows carry `workOrderId`, `woNo`, `containerNo` | Clock-on / done straight from My tasks; show WO no. and box on the card |
| 16-1 / 17-5 | `GET /technicians` also opens with `repair.cleaning.view` or `repair.pti.view` (reading only) | Operator / technician pickers work for cleaning-only and PTI-only users; send `?branchId=` to keep to one depot |
| 20-3 | No change needed: `GET /setup/depot-profiles` is open to every signed-in user (tested with a depot-only user) | Read the billing mode from it for the billing tabs; remove any workaround |
| 27-1 / 21-7 | The audit search and export query (`from`, `to`, `module`, `userId`, `source`, `action`, `entityType`, `entityId`, `ref`, `q`, `branchId`) is declared | Use the generated types; drop hand-written ones |
| G-M02-50 | `GET /cases?priority=NORMAL\|URGENT\|EXPRESS` | Priority filter on the server |
| G-M02-51 | Estimate line `unpricedCode` (NOT_CODED, TARIFF_NOT_CONNECTED, NO_TARIFF, CLIENT_RATE_CARD, FX_RATE_MISSING, NO_RATE) and `unpricedReason`; both null on a priced line | Translate the code (EN + TH); the reason is the detail, English. Stop reading `overrideReason` for this |
| G-M02-52 | Estimate detail `sendToEmails`: before sending, who gets the PDF. `[]` = e-mail owner without an address (warn: nobody will get it). `null` = no mail goes out (other channel, client depot decides, within the auto-approve limit, already sent) | Show the addresses in the Send dialog; warn on `[]`; show nothing on `null` |
| G-M02-53 | `createdByName` on case `events` and on estimate `history` | Show the name |
| G-M13-02 (part) | Labour entry `technicianName` | Show it. **The overtime flag is not built**: the entry stores one blended rate, so it needs a new column |
| G-M13-03 | Work order `caseNo`, `supervisorName` (list and detail) | Show both; link the case no. |
| G-M13-04 | QC check `checkedByName` and `failedTasks: [{ taskNo, note }]` (empty when passed). Status log has `byName` | Stop parsing `failedTasksJson` |
| G-M13-05 | `GET /work-orders?technicianId=&q=` (q = start of the WO no., case no. or container no.) | Search box and technician filter on the server |
| G-M13-06 | `POST /work-orders/{id}/labour/{labourId}/reverse` takes an optional `rowVersion` (the **work order's**); an old one answers 409 | Send it; on 409 reload the job |

All work order POST answers carry the same names as GET, so no reload is needed after an action.
