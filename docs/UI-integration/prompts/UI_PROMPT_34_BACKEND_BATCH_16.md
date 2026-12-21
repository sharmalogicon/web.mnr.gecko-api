# UI prompt 34 — backend batch 16: modifications and emergency (prompts 24–25) (2026-12-21)

Backend: worktree `platform`, branch `feat/repair-p0`, local only (not deployed): rebuild and restart the API (Repair changed).
Everything is additive. **The OpenAPI is the contract**; where this file disagrees, the OpenAPI wins: say so in the result.

## Modifications (prompt 24)

| Gap | Backend change | What the UI does |
|---|---|---|
| 24-1 | New `GET /api/repair/modifications/summary?branchId=` (modification view right, same door as the list) → `ModificationSummaryDto { total, open, byStatus[{status,count}] }`; `open` = PROPOSED .. COMPLETED (the list's `open=true`); `byStatus` most first. Counts only: no money totals (estimate totals stay per row, per currency) | Drive the stats cards from the summary (drop "on this page"); a card's drill-down = list with `status=` / `open=true` |
| 24-2 | `createdAt` is a sort field of `GET /modifications` (`sort=createdAt` / `-createdAt`) | Make "Requested" sortable |
| 24-3 | `ModificationDto.workOrderStatus` (string?, enum PLANNED, RELEASED, IN_PROGRESS, ON_HOLD, AWAITING_QC, COMPLETED, CANCELLED) = its work order's status; null before Start. On the list, GET one and every write answer | Enable "Complete" only when `workOrderStatus = COMPLETED`; show it as a badge next to the WO no. |
| 24-4 | `POST /modifications`, `PUT /modifications/{id}` and every step route (`estimate`, `class-submit`, `class-approve`, `approve`, `start`, `complete`, `certify`, `reject`, `cancel`) declare 400 `HttpValidationProblemDetails` and 409 problem; create's 409 has `code: NO_SERIES` (no REPAIR_MOD series); a stale rowVersion is 409 too; 422 STATE unchanged | Handle as §3 (field errors under the fields; NO_SERIES → "set up the MOD number series") |
| 24-5 (+ 25-6) | `AttachmentDto.ownerType` is published as an enum: SURVEY, SURVEY_DAMAGE, SURVEY_ITEM, REPAIR_CASE, EQUIPMENT_VISIT, UNIT_TEST, ESTIMATE, ESTIMATE_LINE, CLEANING_JOB, MODIFICATION, INCIDENT (exactly what the server accepts; a test keeps them equal). The multipart `ownerType` field of `POST /attachments` and the `?ownerType=` query stay plain strings in the document (the schema transformer only reads DTO properties) | Type the constant as `AttachmentDto['ownerType']` (`"MODIFICATION"`, `"INCIDENT"`) instead of a bare string |

## Emergency incidents (prompt 25)

| Gap | Backend change | What the UI does |
|---|---|---|
| 25-1 | `GET /api/repair/incidents` takes `closedFrom` / `closedTo` (depot days of `closedAt`, like `from` / `to` on `reportedAt`). New `GET /api/repair/incidents/summary?branchId=` (incident view right, same door as the list) → `IncidentSummaryDto { open, byStatus[{code,count}], bySeverity[{code,count}] (open incidents only), criticalOpen, closedToday }`; "today" = the depot's day (the tenant's latest depot day without `branchId`) | Put the "Closed today" tile back from `closedToday`; drive the other tiles from the summary (one call instead of several `includeTotal` calls); "closed today" drill-down = list with `closedFrom=closedTo=<depot today>` |
| 25-2 | New `POST /api/repair/incidents/{id}/lead` body `{ leadResponderUserId, rowVersion, note? }` → `IncidentDto`. 400 field `leadResponderUserId` when not a user of the tenant or already the lead; 422 when CLOSED / CANCELLED; 409 stale rowVersion. Written on the timeline as a NOTE "Lead responder: A → B. note"; in the audit trail. Create now also refuses (400) a `leadResponderUserId` that is not a tenant user | Make the lead editable (user picker) while the incident is OPEN / ON_SITE / CONTAINED; read-only otherwise |
| 25-3 | Create and `POST /{id}/severity` answers carry `alertQueued` (bool?) and `alertRecipientCount` (int?): set only when the incident is / became CRITICAL — `true` + count = e-mail queued to INCIDENT_ALERT_EMAILS; `false` + 0 = no addresses set; both null otherwise (no alert applies). Owner 2026-12-21: e-mail only is fine for go-live | After a CRITICAL report / raise: "Alert e-mailed to N addresses" or a warning "No alert addresses set (Settings → INCIDENT_ALERT_EMAILS)"; nothing when null |
| 25-4 | `POST /incidents` and every action route (incl. `/lead`) declare 400 `HttpValidationProblemDetails` and 409 problem; create's 409 has `code: NO_SERIES` (no REPAIR_EMG series); 422 STATE stays on the actions | Handle as §3 (field errors under the fields, NO_SERIES → "set up the EMG number series") |
| 25-5 | `IncidentDto.currentResponders` = `[{ userId?, partyCode?, name, role?, joinedAt }]`: joined minus left from the timeline (same responder by user, else party, else name, case ignored), oldest first. On GET one and every write answer; **null in the list** (no timeline there) | Drop the browser fold of the timeline; show `currentResponders` |
| 25-6 | Done by the modifications part of this batch (attachment `ownerType` enum, 24-5) | See that section |

