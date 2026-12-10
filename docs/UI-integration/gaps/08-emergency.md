# 08 — Emergency: UI ↔ Repair API gaps

Emergencies and incidents in the depot (REPAIR_EMG): spills, fires, DG residue, reefer alarms, structural / handling damage — reported, responded to,
contained, closed (optionally billing a call-out), with an append-only timeline. Pages: `/emergency`, `/emergency/[id]` (the list's "Report Emergency"
links to `/emergency/new`, which does not exist). API: `/api/repair/incidents/*`. Phase B, group C — 2026-11-28. Flow from `RepairIncidents` (doc 03 P10d).

**API state machine (`status`)**: `OPEN` → `/on-site` → `ON_SITE` → `/contained` → `CONTAINED` → `/close` → `CLOSED` (contained may be skipped:
`/contained` from OPEN, `/close` from ON_SITE); `/cancel` (false alarm, duplicate: reason) from OPEN / ON_SITE / CONTAINED → `CANCELLED`.
`?open=true` = OPEN, ON_SITE, CONTAINED, sorted critical first. `severity` LOW / MEDIUM / HIGH / CRITICAL (C# `AllowedValues`, not in the OpenAPI).
Timeline `updateKind`: status moves, severity changes, notes, `RESPONDER_JOINED` / `RESPONDER_LEFT` (values not listed in the OpenAPI). The UI's
`active | responding | resolved | closed` and seed types (`spill_response`, …) are replaced by these and by the `INCIDENT_TYPE` code list
(DG_RESIDUE, FIRE, HANDLING_DAMAGE, LEAK, PEST, REEFER_ALARM, STRUCTURAL …; Platform `GET /api/master/code-lists/INCIDENT_TYPE`).
Permissions (`GET /api/repair/access`): `repair.incident.view`, `repair.incident.manage`. Verdict `MISSING-SCREEN` = the API has it, no page does.

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size S/M/L |
|---|---|---|---|---|---|---|---|
| G-M08-01 | `/emergency` | Table from `emergencyRepo.list()` (seed) | `GET /api/repair/incidents` · `IncidentDto[]` (filters `branchId`, `status`, `severity`, `containerNo` exact, `open`; newest first, at most 500; `timeline` always empty in the list) | RESHAPE | Async load per depot | Bare array capped at 500, not `PagedResult`; list should use a summary DTO without `timeline` / `billing` (always empty there) | M |
| G-M08-02 | `/emergency` | Reference as route id | `incidentNo` · `incidentId` (guid) | RESHAPE | Show `incidentNo`; route `/emergency/{incidentId}` | — | S |
| G-M08-03 | `/emergency` | Equipment | `containerNo` (optional: an incident may have no box) | RESHAPE | Show "—" when null | — | S |
| G-M08-04 | `/emergency` | "Customer" (shows the depot code) | No customer on an incident (`billToPartyCode` only when a call-out is billed) | UI-ONLY | Drop the column; show depot (`branchId` → `GET /api/branches`) and `summary` instead | Ask the owner | S |
| G-M08-05 | `/emergency` | Type badge (leak / fire / spill / structural / other) | `incidentTypeCode` · `INCIDENT_TYPE` | RESHAPE | Label from the code list; colour per code | — | S |
| G-M08-06 | `/emergency` | Severity (critical / high / medium; LOW folded into medium) | `severity` LOW / MEDIUM / HIGH / CRITICAL | RESHAPE | Four values as the API has them | Enum not in the OpenAPI | S |
| G-M08-07 | `/emergency` | Status (active / responding / resolved / closed) | `status` OPEN, ON_SITE, CONTAINED, CLOSED, CANCELLED | RESHAPE | Badge per API status; CONTAINED is not "resolved" | Enum not in the OpenAPI | S |
| G-M08-08 | `/emergency` | Reported (date only) | `reportedAt` (date-time) | EXISTS | Date + time (depot time zone) | — | S |
| G-M08-09 | `/emergency` | Location (depot code) | `locationText`, `latitude`, `longitude` | RESHAPE | Show `locationText` | — | S |
| G-M08-10 | `/emergency` | "Active Emergencies" banner (active + responding) with "Respond" | `GET /api/repair/incidents?open=true&branchId=` (OPEN, ON_SITE, CONTAINED; critical first) | RESHAPE | Banner from the `open=true` call in the API's order; Respond → detail | — | S |
| G-M08-11 | `/emergency` | Stats: Active / Critical / Resolved Today / Total | Counts from the list; no date filter, no KPI tile | RESHAPE | Active = open list; Critical = open + CRITICAL; Total = loaded rows | "Closed today" needs `from` / `to` (on `closedAt` / `reportedAt`) on `GET /incidents`, or `openIncidents` / `criticalIncidents` on `DepotKpiDto` | S |
| G-M08-12 | `/emergency` | Search (reference, equipment, customer) | `containerNo` exact only | RESHAPE | Client-side filter on loaded rows | `containerNo` prefix + `q` (incidentNo, summary, location) | S |
| G-M08-13 | `/emergency` | Status filter (4 UI values); no severity filter | `?status=`, `?severity=` | RESHAPE | API status values + a severity filter | — | S |
| G-M08-14 | `/emergency` | Row actions "Update Status", "Create Report" (no-ops) | Status moves are POSTs on the detail; no incident report | RESHAPE | Drop from the row menu; act on the detail (G-M08-30 …); report: G-M08-35 | — | S |
| G-M08-15 | `/emergency` | Pagination (fixed page 1); no depot picker; Report button always shown | Not paged; `branchId`; `repair.incident.manage` | RESHAPE | Client paging; depot picker from `/access`; Report only with manage | see G-M08-01 | S |
| G-M08-16 | `/emergency` → `/emergency/new` | "Report Emergency" links to a page that does not exist | `POST /api/repair/incidents` · `CreateIncidentRequest` (`branchId`, `incidentTypeCode`, `summary`, `locationText`, `severity`, `description`, `containerNo` (must be in the registry: `GET /api/master/containers/validate/{containerNo}`), `isHazmat`, `unNumber` (4 digits, hazmat only), `latitude` + `longitude` (together), `reportedAt` (not in the future), `reporterName` (outside reporter), `leadResponderUserId`, `clientRef`) → `IncidentDto` | MISSING-SCREEN | Build `/emergency/new`: a short, phone-friendly form (type, severity, summary, location + device GPS, box, hazmat / UN no., reporter), `clientRef` for safe retry; then open the detail | — | M |
| G-M08-17 | `/emergency/[id]` | Detail by reference; "Did you mean" suggestion | `GET /api/repair/incidents/{incidentId}` · `IncidentDto` with `timeline` | RESHAPE | Load by guid; drop the suggestion (UI-ONLY) | 404 not documented | S |
| G-M08-18 | `/emergency/[id]` | Title = type label; subtitle depot · reported | `summary`, `incidentTypeCode`, `branchId`, `reportedAt` | RESHAPE | Title = `summary`, type pill, depot · reported | — | S |
| G-M08-19 | `/emergency/[id]` | Severity pill / metric with tone | `severity` | EXISTS | Four values | — | S |
| G-M08-20 | `/emergency/[id]` | Cost metric `฿{costThb}` | `responseCost`, `currencyCode` (set at close) | RESHAPE | Show when set, in `currencyCode` | — | S |
| G-M08-21 | `/emergency/[id]` | Alert banner while not closed | `status` not CLOSED / CANCELLED | RESHAPE | Same rule with API statuses; `isHazmat` + `unNumber` in the banner | — | S |
| G-M08-22 | `/emergency/[id]` | Details: equipment, depot, type, severity, reported, resolved, cost, summary | `containerNo`, `branchId`, `incidentTypeCode`, `severity`, `reportedAt`, `onSiteAt`, `containedAt`, `closedAt`, `responseCost`, `summary`, `description`, `isHazmat`, `unNumber`, `reporterName`, `reportedByUserId`, `leadResponderUserId` | RESHAPE | "Resolved" → On site / Contained / Closed times; show reporter and lead responder (names via `GET /api/users/{userId}`) | Add `reportedByName`, `leadResponderName` (user lookup needs user-admin rights) | S |
| G-M08-23 | `/emergency/[id]` | (nothing) outcome | `resolutionSummary`, `rootCause`, `cancelReason`, `repairCaseId` / `caseNo` | EXISTS | Outcome card; link to the case | — | S |
| G-M08-24 | `/emergency/[id]` | "Response Timeline" (reported + resolved only) | `timeline[]` · `IncidentUpdateDto` (`updateKind`, `fromStatus` / `toStatus`, `fromSeverity` / `toSeverity`, `responder*`, `note`, `occurredAt`, `createdBy`) | RESHAPE | Timeline from `timeline` | `updateKind` values undocumented; add `createdByName` | S |
| G-M08-25 | `/emergency/[id]` | "Add Update" + "Post Update" (no-op) | `POST /api/repair/incidents/{incidentId}/notes` · `IncidentActionRequest { rowVersion, note }` | EXISTS | Post the note, re-render from the answer | — | S |
| G-M08-26 | `/emergency/[id]` | "Responders on Scene" (seed `responderIds`) | Derived: `timeline` RESPONDER_JOINED minus RESPONDER_LEFT; `leadResponderUserId` | RESHAPE | Compute who is on scene from the timeline | Optional: `responders` (current, with role) on `IncidentDto` | S |
| G-M08-27 | `/emergency/[id]` | (no action) a responder joins / leaves | `POST …/responders/joined`, `…/responders/left` (`responderUserId` or `responderPartyCode` or `responderName`, `responderRole`) | EXISTS | "Add responder" (user / outside party / name + role), "Left" per responder | — | S |
| G-M08-28 | `/emergency/[id]` | "Location" card (depot code) | `locationText`, `latitude`, `longitude` | RESHAPE | Text + map link when coordinates exist | — | S |
| G-M08-29 | `/emergency/[id]` | (no action) responders on site | `POST …/on-site` (OPEN) | EXISTS | "On site" button | — | S |
| G-M08-30 | `/emergency/[id]` | "Mark as Resolved" | No RESOLVED: `POST …/contained` (OPEN / ON_SITE) | RESHAPE | Rename "Contained" | — | S |
| G-M08-31 | `/emergency/[id]` | "Close Incident" (no-op) | `POST …/close` (ON_SITE / CONTAINED): `resolutionSummary` (required), `rootCause`, `responseCost`, `calloutChargeable` + `billToPartyCode` (+ `calloutChargeCode`, default setting `CALLOUT_CHARGE_CODE`) → `billing` note in that answer | RESHAPE | Close dialog with these fields; show the returned `billing` note | `billing` is only in the close answer: a later GET cannot say what was billed — keep it (or the billable item id) on the incident | S |
| G-M08-32 | `/emergency/[id]` | "Create Repair Job" (no-op) | `POST …/case` → DAMAGE case for the box in the depot; `repairCaseId`, `caseNo` | EXISTS | Enabled when `containerNo` is set and `repairCaseId` is null; then link to the case | — | S |
| G-M08-33 | `/emergency/[id]` | (no action) change severity | `POST …/severity` (`severity`, `note`) | EXISTS | Severity menu | — | S |
| G-M08-34 | `/emergency/[id]` | (no action) cancel | `POST …/cancel` (`reason`: false alarm, duplicate) | EXISTS | Cancel with reason | — | S |
| G-M08-35 | `/emergency/[id]` | "Generate Report" | No incident PDF / report (`/reports` has none for incidents) | MISSING | Print an incident report | `GET /api/repair/incidents/{incidentId}/pdf` (details + timeline) — Ask the owner | M |
| G-M08-36 | `/emergency/[id]` | "Call for Backup" | No call-out / notification route (P10d open: no notification on CRITICAL) | UI-ONLY | Drop, or turn into "Add responder" | Ask the owner (Notification hook) | S |
| G-M08-37 | `/emergency/[id]` | Errors | problem+json 400, 403, 404, 409 (`rowVersion`), 422 `STATE` | RESHAPE | Show the problem title; reload on 409 | Only 400 documented on the writes | S |

## API with no screen
- `POST /api/repair/incidents` — reporting (no page; G-M08-16).
- `POST /api/repair/incidents/{incidentId}/on-site`, `/severity`, `/cancel`, `/responders/joined`, `/responders/left` — no button today.
- Incidents have no audit route (`/cleaning/jobs/{id}/audit` and `/pti/jobs/{id}/audit` exist); the timeline covers most of it.

## Ask the owner
1. **Customer on an incident** (G-M08-04): drop, or record the box owner / customer on the incident?
2. **Incident report PDF** (G-M08-35): needed (for the owner, insurer, authorities)?
3. **"Call for Backup"** (G-M08-36): drop, or notify the depot manager / on-call list (Notification module) — also the P10d open item "notify on CRITICAL".
4. **Photos** of an incident: attachments do not accept owner type `INCIDENT` yet (P10d "incident photos via doc.attachment later"). Needed for go-live?
5. **Report from a phone** (G-M08-16): is `/emergency/new` mainly a mobile flow (GPS, camera) — shapes the page design.
