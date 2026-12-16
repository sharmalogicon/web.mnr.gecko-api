# UI prompt 25 — Emergency incidents (register, detail, mobile-first report)

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`).
**Goal:** wire the emergency pages to `/api/repair/incidents/*`, add the missing `/emergency/new` (mobile-first), and follow the API's
flow (OPEN → ON_SITE → CONTAINED → CLOSED, or CANCELLED) with its timeline, responders, photos, call-out billing and PDF.
**Order:** area prompt 25 of 12–27 (see `UI_PROMPT_11_AREA_WIRING_INDEX.md`). Run after 24, before 26.
**Depends on:** prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules) (and prompts 02–10 as listed there). Prompt 12 (cases) should be
done: "Create repair job" links to the case page.

Same rules as prompt 11 §2. Contract: `openapi/repair-api.json` (digest: section "Repair — incidents", schemas `IncidentDto`,
`IncidentUpdateDto`, `IncidentActionRequest`, `CreateIncidentRequest`, `AttachmentDto`, `RepairAuditResponse`).
Gap rows: `gaps/08-emergency.md` (written 2026-11-28; several rows are closed since — this prompt is the current state).
Owner decisions: `PHASE_C_DECISIONS.md` #31 (box owner from the visit, notify on CRITICAL, photos owner type `INCIDENT`, `/emergency/new`
mobile-first, incident PDF) and #40 (EMERGENCY charges use the global standard charge codes for now).
Batch notes folded in: prompt 03 rows 5, 6, 10; prompt 04 row 6; prompt 05 row 14; prompt 06 row 5; prompt 09 row 5.

## 1. Scope

### Pages to change
| Existing path | File(s) | What changes |
|---|---|---|
| `/emergency` | `src/app/emergency/page.tsx` | Live board (`open=true`) + paged register, API statuses / severities, search `q`, filters, date range, depot scope |
| `/emergency/[id]` | `src/app/emergency/[id]/page.tsx`, `EmergencyDetail.module.css` | `[id]` = `incidentId` (guid). Real fields, timeline, responders, action bar per status, photos, history, PDF, billing line |

### Pages to add
| Route | What |
|---|---|
| `/emergency/new` | Report an incident: one column, phone-first (#31). The list's "Report Emergency" already links here (today a dead link) |

Add the NAV child "Report emergency" (`/emergency/new`, `repair.incident.manage`) and its route-table row (prompt 01 step 7 test).

### Files to add / remove
- Add `src/lib/repos/http/incidents.ts` (async, typed from the schema): `list`, `get`, `create`, the 10 actions, `audit`, `pdf`.
- Remove `src/lib/repos/emergency.ts`, `src/lib/types/emergency.ts` (and their exports in `repos/index.ts`, `types/index.ts`).
- Drop the "Did you mean" suggestion (`nearestReference`) on the detail (G-M08-17, UI-only).

### Features to drop
| Feature | Why |
|---|---|
| "Customer" column showing the depot code | Replaced by "Box owner" `ownerPartyCode` (#31, from the visit at report time) |
| "Call for Backup" button | #31: the API mails the depot's alert list when an incident is or becomes CRITICAL; on-scene help = "Add responder" |
| Row actions "Update Status", "Create Report" | Act on the detail only (G-M08-14); report = the PDF there |
| "Mark as Resolved" / statuses `active`, `responding`, `resolved` | No RESOLVED in the API: OPEN, ON_SITE, CONTAINED, CLOSED, CANCELLED |
| Seed types (`spill_response`, …) and the `costThb` metric | Code list `INCIDENT_TYPE`; `responseCost` in `currencyCode` |

## 2. `/emergency` — board and register

### Data
**Live board** (banner above the table): `GET /api/repair/incidents?open=true&branchId=<depot>&pageSize=50&includeTotal=true`. Keep the
API's order (critical first) — send **no** `sort` here. Card per incident: `incidentNo`, severity badge, type label, `summary`,
`locationText`, `containerNo`, `reportedAt` (time ago + depot time), `isHazmat` + `unNumber` (red "HAZMAT UN 1203"). Click → detail.
Refetch every 60 s while the page is visible.

**Register** (table): `GET /api/repair/incidents` → `PagedResultOfIncidentDto` (`timeline` is always empty in the list). Query:
| Param | From |
|---|---|
| `branchId` | `useDepot().branchId` (omit for "All depots") |
| `q` | search: incident no., summary / place words or container prefix |
| `status` | status filter (5 API values) |
| `severity` | severity filter (LOW, MEDIUM, HIGH, CRITICAL) |
| `open` | "Open only" toggle (default off in the register; the banner shows the open ones) |
| `from`, `to` | date range = **depot days** of `reportedAt` (`yyyy-MM-dd` in the depot's time zone, never the UTC day) |
| `page`, `pageSize`, `includeTotal`, `sort` | `usePaged`; sort fields `incidentNo`, `incidentTypeCode`, `severity`, `status`, `containerNo`, `reportedAt`, `closedAt`. No sort = latest first |

Columns:
| Column | Field(s) |
|---|---|
| Incident no. (link) | `incidentNo` → `/emergency/{incidentId}` |
| Type | label of `incidentTypeCode` from Platform `GET /api/master/code-lists/INCIDENT_TYPE` (raw code when unknown); colour per code |
| Severity | `SeverityBadge`: LOW grey, MEDIUM amber, HIGH orange, CRITICAL red (all four values; do not fold LOW into MEDIUM) |
| Status | `StatusBadge recordType="incident"` with the 5 API values |
| Summary | `summary` |
| Container | `containerNo` or "—" (an incident may have no box) |
| Box owner | `ownerPartyCode` + name (`GET /api/master/parties/{partyCode}`, cached per code) or "—" |
| Location | `locationText` |
| Reported | `reportedAt` date + time in the depot zone |
| Closed | `closedAt` or "—" |
| Depot | branch code — only with "All depots" |

Stats cards (each one small paged call with `pageSize=1&includeTotal=true`, same `branchId`):
- Active = `open=true` · Critical open = `open=true&severity=CRITICAL` · Reported today = `from=<today>&to=<today>` (depot day) ·
  Total = `totalCount` of the register's current filter.
- "Resolved / closed today" is **not** offered: the API filters only on `reportedAt` (`// GAP 25-1`).

### Actions
- "Report emergency" → `/emergency/new`, shown when `can('repair.incident.manage')`.
- Row action "View" only. Remove `emergencyRepo.list()` at module scope.

## 3. `/emergency/[id]` — detail

### Data
- `GET /api/repair/incidents/{incidentId}` → `IncidentDto` with `timeline[]`. 404 → "Not found or not in your depots".
- `useShellTitle(incidentNo)`; never show the guid.
- Photos: `GET /api/repair/attachments?ownerType=INCIDENT&ownerId={incidentId}` → `AttachmentDto[]`.
- History tab: `GET /api/repair/incidents/{incidentId}/audit` → `RepairAuditResponse` (`entries[]`: `at`, `actorName`, `action`,
  `summary`, `reason`, `changes[]`). Load when the tab opens.
- Every action answers the full `IncidentDto` (with timeline): replace the cached record; no extra GET.

### Layout
- Alert banner while `status` is OPEN / ON_SITE / CONTAINED: severity colour; "HAZMAT — UN {unNumber}" when `isHazmat`.
- Header: `summary`; pills: type, severity, status. Sub-title: depot code · `reportedAt`.
- Details card: `incidentNo`, `containerNo` (or "No container"), Box owner (`ownerPartyCode` + name), `locationText` (+ "Open map" link
  `https://www.google.com/maps?q={latitude},{longitude}` when both are set), `description`, Reported by (`reportedByName` ?? `reporterName`
  ?? "—"; `reporterName` = an outside reporter), Lead responder (`leadResponderName` ?? "—").
- Times card: Reported `reportedAt`, On site `onSiteAt`, Contained `containedAt`, Closed `closedAt` (each "—" when null).
- Outcome card (CLOSED / CANCELLED): `resolutionSummary`, `rootCause`, `responseCost` in `currencyCode`, `cancelReason`.
- Billing line (CLOSED): the `billing` text as the API sends it (it is filled on every read once closed). When `billableItemId` is set:
  "Open in billing" → the To-bill tab of `/billing` (prompt 20). Call-out shown as `calloutChargeable` Yes / No, `billToPartyCode`,
  `calloutChargeCode`.
- Repair job: `caseNo` link → `/repair/{repairCaseId}` when set.
- **Responders on scene**: derived from `timeline` in time order — key = `responderUserId` ?? `responderPartyCode` ?? lower-case
  `responderName`; RESPONDER_JOINED adds (with `responderRole`), RESPONDER_LEFT removes. Show name (`responderName` / party code /
  the user's name from the technician list), role, since when; a "Left" button per row.
- **Timeline** (oldest at the bottom or top, pick one and keep it): one row per `IncidentUpdateDto`, icon per `updateKind`:
  `STATUS_CHANGE` "{fromStatus} → {toStatus}", `SEVERITY_CHANGE` "{fromSeverity} → {toSeverity}", `NOTE`, `RESPONDER_JOINED`,
  `RESPONDER_LEFT` ("{name} ({role}) joined / left"); plus `note`, `occurredAt`, `createdByName` (fallback "—"). A server note such as
  "Call-out not billed. …" is a NOTE row like any other.
- Tabs: Timeline · Photos · History.

### Statuses and actions (from `RepairIncidents`; refused = 422 `STATE`)
| Status | Actions offered |
|---|---|
| `OPEN` | On site · Contained · Change severity · Add responder · Responder left · Create repair job · Cancel · Add note |
| `ON_SITE` | Contained · Close · Change severity · Add responder · Responder left · Create repair job · Cancel · Add note |
| `CONTAINED` | Close · Change severity · Add responder · Responder left · Create repair job · Cancel · Add note |
| `CLOSED`, `CANCELLED` | Add note · Create repair job (API decides) |

Print PDF and photos: every status. **Create repair job** only when `containerNo` is set and `repairCaseId` is null; the API answers 422
when the box is not in a depot ("… is not in a depot") — show it.

### Action calls
All: `POST /api/repair/incidents/{incidentId}/<action>` with `IncidentActionRequest` (**`rowVersion` always**, also for notes). Disable the
button while it runs; no auto-retry.
| Button | Route | Body besides `rowVersion` | Dialog |
|---|---|---|---|
| On site | `/on-site` | `note` (optional) | confirm |
| Contained | `/contained` | `note` (optional) | confirm |
| Close | `/close` | `resolutionSummary` (required), `rootCause`, `responseCost` (number; currency = the depot's, returned in `currencyCode`), `calloutChargeable` (checkbox), `billToPartyCode` (required when chargeable; party search prefilled with `ownerPartyCode`) | yes |
| Cancel | `/cancel` | `reason` (required: "False alarm" / "Duplicate" quick picks + free text) | yes |
| Change severity | `/severity` | `severity` (4 buttons), `note` | yes |
| Add note | `/notes` | `note` (required) | inline box under the timeline |
| Add responder | `/responders/joined` | one of `responderUserId` (technician picker: `GET /api/repair/technicians?branchId=<incident branchId>&status=ACTIVE` → `userId`, `displayName`), `responderPartyCode` (party search, e.g. fire brigade / contractor), `responderName` (free text); `responderRole`; `note` | yes |
| Responder left | `/responders/left` | the same identity field(s) as the join row | confirm |
| Create repair job | `/case` | — | confirm; then show the `caseNo` link |
| Print PDF | `GET /incidents/{incidentId}/pdf` (`application/pdf`, any status) | — | open in a new tab |

**Close and #40:** do **not** show a charge-code picker. The API bills a chargeable call-out with the setting `CALLOUT_CHARGE_CODE`
(catalogue default `EMERGENCY`), else the tenant's one active charge code of kind `EMERGENCY_CALLOUT`. When none is found the incident still
closes, **not billed**: the answer's `billing` text and a timeline NOTE say why — show the `billing` text in a toast and on the page.
The price is the SERVICE rate of that code in the REPAIR tariff (Revenue): nothing to compute in the browser.

**CRITICAL alert (#31):** reporting an incident as CRITICAL, or raising it to CRITICAL, makes the API queue an alert e-mail to the depot's
addresses in the setting `INCIDENT_ALERT_EMAILS` (set on the settings page, prompt 26; empty = no mail). Staying CRITICAL is not mailed
again. After such a save show the hint "Depot alert e-mail goes to the alert list (Settings → INCIDENT_ALERT_EMAILS)". No in-app
notification, no bell (decision #3).

**Photos (#31):** `POST /api/repair/attachments` multipart: `file`, `ownerType=INCIDENT`, `ownerId={incidentId}`, `kind=PHOTO`
(or `VIDEO` / `DOCUMENT`), `stage` optional, `caption`, `takenAt`, `latitude` / `longitude` when the browser gives them, `clientRef` uuid per
file. Thumbnails from `…/{attachmentId}/content`; hide / unhide as in prompt 24 §3. Delete only for a file the user just added; show a 422.

### Errors to handle
| Answer | Where | What the page does |
|---|---|---|
| 400 (`errors`) | create (`branchId`, `incidentTypeCode`, `unNumber`, `latitude`, `reportedAt`, `containerNo` "not in the registry"), close (`resolutionSummary`, `billToPartyCode`), cancel (`reason`), responders (`responderName`, `responderPartyCode`), notes (`note`) | message under the field |
| 404 | GET, actions | not-found state |
| 409 `concurrency_conflict` | actions | "Someone changed this", Reload, keep the typed dialog text |
| 409 `NO_SERIES` | create | show the title (number series REPAIR_EMG not set up) |
| 422 `STATE` | actions | title beside the action (e.g. "Incident {incidentNo} is CLOSED.") |
| 403 | any | "You do not have permission for this"; a create naming another depot = 403 "That branch is outside your access." |

### Permissions (seam)
`can('repair.incident.view')`: register, detail, timeline, photos list, history, PDF.
`can('repair.incident.manage')`: Report, every action, notes, responders, photo upload / hide / delete.
"Create repair job" also needs a case right on the server; on 403 show the message.

## 4. `/emergency/new` — report (mobile-first, #31)

Design for a phone first (360 px wide), then tablet / desktop: one column, large tap targets (≥ 44 px), no table, sticky "Report" bar at the
bottom, the keyboard type per field (`inputmode="numeric"` for the UN no.). Use the existing `FormPageShell` and gecko classes (`CLAUDE.md`:
no new inline styles); add a CSS module for the phone layout.

### Form (`CreateIncidentRequest`)
| Order | Field | Input | Rule |
|---|---|---|---|
| 1 | `severity` | 4 big buttons LOW / MEDIUM / HIGH / CRITICAL (colours as the badge) | required; no default |
| 2 | `incidentTypeCode` | chips from code list `INCIDENT_TYPE` | required |
| 3 | `summary` | one line | required |
| 4 | `locationText` | one line ("Block C row 4", "Wash bay 2") | required |
| 5 | `latitude`, `longitude` | "Use my location" button (`navigator.geolocation`, high accuracy, 10 s timeout); shows the fix; "Clear" | optional; both or neither |
| 6 | `containerNo` | text, upper-case, spaces / dashes stripped; no format check (TOS accepts any format) | optional; 400 when not in the registry → under the field |
| 7 | `isHazmat` | toggle | — |
| 8 | `unNumber` | 4 digits, shown only when hazmat | 400 otherwise |
| 9 | `description` | text area | optional |
| 10 | Photos | camera input (`accept="image/*" capture="environment"`, multiple), thumbnails, remove before send | uploaded after create |
| 11 | More (collapsed) | `reportedAt` ("Happened earlier?" date-time in the depot zone; not in the future), `reporterName` (outside reporter), `leadResponderUserId` (technician picker) | optional |
| — | `branchId` | the header depot; with "All depots" a required depot select (only the user's depots with `repair.incident.manage`) | required |
| — | `clientRef` | `crypto.randomUUID()` once per form open | same key again = same incident |

Submit: `POST /api/repair/incidents` → `IncidentDto` → upload the held photos (owner type INCIDENT, `takenAt` = capture time, lat / long
when known) → `router.replace('/emergency/{incidentId}')`. A photo that fails does not block: the detail says "n photos not uploaded — add
them on the Photos tab". If the POST fails on the network, keep the form and the `clientRef`; the user presses Report again (safe retry).
When severity is CRITICAL, the confirm step says "An alert e-mail goes to the depot's alert list".

## 5. Mock

In `src/lib/api/mock/` (same shapes as the contract; `scripts/contract-check.ts` covers each):
- Fixtures: ≥ 40 incidents over 2 depots, every status and severity, some without a box, some hazmat with a UN no., some with lat / long,
  some CLOSED with call-out billed (`billing`, `billableItemId`) and one CLOSED "not billed" (with its NOTE), some with `repairCaseId`;
  timelines with joins / leaves; `ownerPartyCode` from the mock visit; names filled (`reportedByName`, `leadResponderName`,
  `createdByName`). Thai-depot style text, no real names.
- Routes: `GET /incidents` (q, status, severity, open with critical-first order, from / to on the depot day of `reportedAt`, containerNo
  prefix, branchId, paging, 7 sort fields, 400 on an unknown sort; list items with `timeline: []`), `GET /incidents/{id}` (404),
  `POST /incidents` (400 field rules of §3, `clientRef` replay, `ownerPartyCode` from an IN_DEPOT mock visit, CRITICAL → record an
  "alert queued" entry visible in the dev toolbar), the 10 actions with the transition table of §3 and the same 422 titles,
  `/close` billing rules (chargeable without payer → 400; a toolbar switch "no call-out code" → closes not billed + NOTE),
  `/case` (422 without box / box not in depot / case exists), `GET …/audit`, `GET …/pdf` (small valid PDF, any status).
- Attachments for owner type `INCIDENT` (shared attachment mock: extend, do not fork). `GET /repair/technicians` if not mocked yet.
- Code list `INCIDENT_TYPE` (DG_RESIDUE, FIRE, HANDLING_DAMAGE, LEAK, PEST, REEFER_ALARM, STRUCTURAL) in the Platform shape.
- D8 rules as prompt 10: `depotmgr` sees one depot; another depot's id → 404; a create with another depot's `branchId` → 403.

## 6. Tests

1. Repo: `http/incidents.ts` sends `rowVersion` on every action including notes; the board call sends `open=true` and no `sort`.
2. Action matrix: `incidentActions(dto)` returns exactly the buttons of §3 for each of the 5 statuses; Create repair job hidden without a
   box or with a case.
3. On-scene fold: join A, join B, A left, join A again → A and B on scene; party / name keys work.
4. Create form: UN no. only with hazmat; lat / long both or neither; `reportedAt` in the future refused before sending; one `clientRef`
   per form open.
5. Date range: `from` / `to` are the depot's local day (test with a time near midnight UTC+7).
6. Contract-check: mock answers conform to `IncidentDto`, `PagedResultOfIncidentDto`, `RepairAuditResponse`, `AttachmentDto`.
7. Permission: `technician` (no incident rights) sees no Emergency menu; `manager` sees Report and the action bar; route table has
   `/emergency/new`.

### Acceptance — mock mode (`owner`, then `manager`, then `depotmgr`; phone width 360 px for steps 1–3)
1. `/emergency/new` on a 360 px window: pick CRITICAL, type LEAK, summary "Tank leaking at C-04", location, "Use my location"
   (allow in the browser), box no., hazmat on, UN 1203, take / pick 2 photos → Report → the detail opens; 2 photos on the Photos tab;
   the dev toolbar shows the alert entry; the hint about the alert e-mail shows.
2. Report again with UN "12" → error under the UN field; hazmat off with a UN no. → error; no field lost.
3. Turn the network off in the toolbar, press Report, turn it on, press Report → one incident only (same `clientRef`).
4. `/emergency`: the new incident is first on the board (critical first). Search `C-04` and the box prefix find it; severity filter,
   date range "today", sort by Reported both ways.
5. Detail: On site → ON_SITE, timeline row "OPEN → ON_SITE". Add responder (technician) as "Leader", add responder by name "Fire brigade"
   → both on scene; "Left" on one → one on scene.
6. Change severity CRITICAL → HIGH with a note → timeline row. Contained → CONTAINED.
7. Create repair job → case link shows. Close: chargeable, payer prefilled with the box owner, resolution, root cause, cost 3500 →
   CLOSED; billing text and "Open in billing" link show. Toolbar "no call-out code", close another → "not billed" text + timeline NOTE.
8. Print PDF opens. History tab lists the steps. Add a note on the CLOSED incident → shown.
9. Two tabs on one OPEN incident: act in one, act in the other → "Someone changed this", Reload.
10. Cancel an OPEN incident without reason → error under the field; with "False alarm" → CANCELLED, actions gone except note.
11. `depotmgr`: only its depot on the board and the list; another depot's incident by URL → not-found state.

### Acceptance — real API (local backend, SCT-TEST tenant, logins `@sct-test.example` as in RESULT_01)
Steps 1 and 4–10 at an SCT-TEST depot (box of the SCT-TEST registry; a box in depot for step 7's repair job). Check the billing text after
close: with SCT-TEST's EMERGENCY charge code it is billed; write the text in the RESULT file. The alert e-mail is only queued if
`INCIDENT_ALERT_EMAILS` is set for that depot — do not set it to a real address. Never use a real customer's login.

## 7. Out of scope / later
- Setting `INCIDENT_ALERT_EMAILS` and `CALLOUT_CHARGE_CODE`: settings page (prompt 26).
- A per-customer EMERGENCY charge code or a charge-code picker on close: later (#40 = global standard codes for now).
- In-app / push notification on CRITICAL, a bell: later (#3; the API sends e-mail only).
- Offline reporting (queue on the phone without a network): not built; the form keeps its data and `clientRef` for a manual retry.
- Dashboard tiles for incidents: prompt 27.

## 8. Backend gaps found
| Id | What | Page meanwhile |
|---|---|---|
| 25-1 | `GET /incidents` filters dates only on `reportedAt`: no "closed today" (`closedFrom` / `closedTo`) and no counts route (`/incidents/summary`) | Tile dropped; other tiles by `includeTotal` calls |
| 25-2 | No route to change the lead responder after reporting (`leadResponderUserId` only on create) | Shown read-only |
| 25-3 | The create / severity answer does not say whether a CRITICAL alert e-mail was queued (no `alertQueued` / addresses count) | Generic hint |
| 25-4 | The contract documents no 400 on `POST /incidents` and the actions (the server sends 400 field errors), and no 422 / 409 `NO_SERIES` on create | Handle as §3 anyway |
| 25-5 | Current responders are not on `IncidentDto` (derived from the timeline in the browser) | Fold in the page (test 3) |
| 25-6 | `POST /attachments` `ownerType` is a plain string in the contract (`INCIDENT` accepted by the server) | Constant `"INCIDENT"` in the repo |
