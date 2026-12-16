# M&R UI ↔ Repair API integration

Owner decisions 2026-11-28: (1) the screens follow the API's model — case → estimate → work order — not the UI's single "RepairJob";
(2) the backend side writes the gap files and paste-ready prompts, a separate UI session changes `src/`; (3) the in-memory repositories stay
as a **mock that answers exactly like the API** (same fields, codes, errors), so a screen works without a running backend.
Same method as Freight (`web.freight.gecko-api/docs/UI-features/handover/`), adapted: M&R has built screens but no page prompts.

## Phases
| Phase | Who | What | Status |
|---|---|---|---|
| A | backend | OpenAPI export + digests, UI inventory, this method | **done 2026-11-28** |
| B | 5 agents, docs only | gap analysis per area → `gaps/<area>.md` | **done 2026-11-28** (621 rows) |
| C | owner | decide UI-only features (drop / build API) and the missing screens | #1–16 **agreed 2026-11-30**; #17–40 at their batch (`PHASE_C_DECISIONS.md`) |
| D | UI session, from prompts | foundation (API client, login, problems, async repos, mock) then area wiring in batches | foundation prompt **written 2026-11-30**: `prompts/UI_PROMPT_01_FOUNDATION.md`; run it in the UI session. Role-based access deferred by the owner 2026-11-30, seam kept: `FUTURE_PERMISSIONS.md` |
| D2 | UI session, from prompts | area wiring, one prompt per area: `prompts/areas/UI_PROMPT_11_AREA_WIRING_INDEX.md` (order + shared rules) then 12–27; backend gaps in `prompts/areas/BACKEND_GAPS_FROM_AREA_PROMPTS.md` | **written 2026-12-16** (contract = D8 export) |
| E | backend | fix confirmed API gaps in passes, re-export OpenAPI each time | paging **done 2026-11-30** (8509112): 24 lists, OpenAPI re-exported; sort (G-M00-25) not built |

## Inputs (Phase A)
- `openapi/repair-api.json` (346 operations, 262 schemas) and `openapi/platform-api.json` (login, users, master data, Revenue container-repair
  tariff / invoices / credit notes / charges). **The OpenAPI is the contract.** Readable: `openapi/repair-api.digest.md`, `platform-api.digest.md`
  (`python openapi/_digest.py` after each export). Export: `Gecko.Repair.Tests` `OpenApiExportTests` with `REPAIR_OPENAPI_OUT` /
  `PLATFORM_OPENAPI_OUT` set (see the test's header).
- `ui-inventory.md`: the 62 pages, the components each pulls in and every repository call (what the page reads / writes today, in memory).
  22 pages call no repository (forms that save nothing, static pages); cleaning, parts, billing, modification and emergency only list / get.
- Backend design: `docs/backend-analysis/` (doc 03 = phases and routes), `docs/backend-code/TODO_BACKEND.md` (what is built, owner rulings, OPEN items).

## Contract quality found in Phase A (→ `gaps/00-foundation.md` in Phase B)
- 34 operations with an untyped success: mostly DELETE answering 200 with no body (should be 204), file downloads (PDF / CSV / content:
  need a `content` type), `PUT /setup/settings/{settingCode}` with no success response at all.
- 140 operations document no 4xx (no 400 / 403 / 404 / 409): the UI cannot type its error handling from the OpenAPI there.
- Enum-like strings (statuses, decisions) are plain strings: Freight added `SchemaEnumAttribute` + `SchemaEnumTransformer` on its branch
  (`fix/freight-api-gaps`); Repair gets them when that branch is merged, or the same fix here.

## UI area → API (first pass, Phase B checks every row)
| No | UI area (pages) | API |
|---|---|---|
| 00 | foundation: login, forgot password, shell, `/` | Platform `/auth/*`, `/auth/me`, `/api/branches`; Repair `/access` (what the caller may do) |
| 01 | dashboard (1) | `/dashboard/kpis`, `/reports` |
| 02 | repair (3) | `/cases`, `/estimates` (+ approvals, send, EDI), `/work-orders` (labour, parts, sublets, QC), `/technicians` |
| 03 | survey (4) | `/surveys`, `/damage-marks`, checklists (`/standards/checklists`), survey PDF / certificate |
| 04 | equipment (4) | `/units` (+ tests, `/units/expiring`), `/intake` (visits, gate-in / out, holds), attachments |
| 05 | storage (1) | **none** — the yard is TOS; candidates: depot visits list (`/intake/visits`) or drop |
| 06 | cleaning (3) | `/cleaning/bays`, `/cleaning/jobs` (+ certificate) |
| 07 | modification (3) | `/modifications` |
| 08 | emergency (2) | `/incidents` |
| 09 | parts (3) | `/parts/*` materials, stores, stock, purchase orders, receipts, stock documents, reorder |
| 10 | billing (2) | `/charges` (billable items, releases) + Revenue `/api/revenue/container-repair/*`, `/api/revenue/credit-notes` |
| 11 | tariff (24) | Revenue `/api/revenue/container-repair-tariffs` (+ the normal `/api/revenue/tariffs` schedule flow: PUBLIC = standard, CONTRACT = liner / customer), surcharges; `/vendor-rate-cards`; `/owner-profiles`. NOT `/api/revenue/repair-tariffs` (that is Fleet's) |
| 12 | settings (8) | `/setup/*` (depot profiles, settings, number series, approval policies, labour rates), `/integration/*`, Platform `/api/users`, `/api/roles`, `/api/notification/providers` |
| 13 | **API with no screen** | work orders, estimates as their own pages, PTI (`/pti`), approvals (no inbox route: approvals are actions on each record), EDI hand-off / exceptions (`/edi`, `/integration`), vendor bills (`/vendor-bills`), purchasing (`/parts/purchase-orders`, receipts), 18 reports (`/reports`), audit search + record trails (`/audit`, `…/{id}/audit`), client depots (`/setup/client-depots`) and work requests (`/cases/work-requests`), holds (`/intake`) |

## Phase B — how each agent works
Groups (one agent each; docs only — never edit `src/`, the backend, the OpenAPI or the database):
- **A** 00 foundation, 01 dashboard, 12 settings · **B** 02 repair, 03 survey, 04 equipment, 05 storage · **C** 06 cleaning, 07 modification,
  08 emergency (+ PTI from 13) · **D** 09 parts, 10 billing (+ vendor bills, purchasing from 13) · **E** 11 tariff (+ owner profiles).

For every page of the group (`ui-inventory.md`), read the page and its components, then list each thing it shows and each action, and find
the API route + field (digest first, the JSON for detail). One row per item in `gaps/<No>-<area>.md`:

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size S/M/L |
|---|---|---|---|---|---|---|---|

- **Id** `G-M<No>-<nn>` (e.g. G-M02-07), numbered per file, never reused.
- **Verdict**: `EXISTS` (route + field named) · `RESHAPE` (exists, the page must change shape: different record, field, status list or flow —
  say how) · `UI-ONLY` (the API has no such thing and should not: propose drop) · `MISSING` (the API should have it: name the route / field)
  · `PHASE2`.
- Statuses and flows come from the API's state machines (doc 03 and the endpoint summaries), not from the UI's seed data.
- References the UI invents (`REP-2026-0042`) become the API's numbers (CASE-…, EOR-…, WO-…); ids are guids; lists are paged; writes send
  `rowVersion`; errors are problem+json with a `code`.
- At the end of each file: **"API with no screen"** — routes of this area no page uses (the owner decides in Phase C which get screens) —
  and **"Ask the owner"** — UI-only features that may matter.
- Report per area: counts by verdict, the Ask-the-owner list, contract defects (untyped responses, missing 4xx) found on the way.
