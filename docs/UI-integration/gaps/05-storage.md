# 05 storage — gap analysis (Phase B, group B)

The yard storage page: a zone / slot map of the depot with check-in / check-out links and per-diem storage records. Page: `/storage`.
Date 2026-11-28. **There is no Repair yard API**: at CONNECTOR / GECKO_TOS depots the yard (slots, moves, storage billing) is the yard system;
Repair only knows the **depot visits** (`/api/repair/intake/visits`: boxes in the depot, `yardLocation` as free text, condition, grade, holds).
At a STANDALONE depot (`DepotProfileDto.yardSource`) Repair keeps the visits itself (gate-in / gate-out / location). Platform master data has the
yard *layout* (`/api/master/yards`, `/yards/{id}/blocks`: blocks with rows / bays / tiers and map position) but no occupancy.

## Rows

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size |
|---|---|---|---|---|---|---|---|
| G-M05-01 | `/storage` | Page purpose "Yard Storage — zone-based yard map" | Boxes in the depot: `GET /api/repair/intake/visits?status=IN_DEPOT&branchId=` → `VisitDto[]` (at most 200) | RESHAPE | Turn the page into **"In depot"**: the list of boxes in the depot now (container, ISO / category, owner, in since, yard location, condition, grade, active holds, open case) **Owner 2026-11-30: "In depot" list.** | Make `GET /intake/visits` paged with `q`, `ownerPartyCode`, `conditionCode`, `hasHolds` filters | M |
| G-M05-02 | `/storage` | Zones A Hazmat / B Food Grade / C General with fixed slot counts (hard-coded) | Platform `GET /api/master/yards?branchId=` and `GET /api/master/yards/{yardId}/blocks` (`blockCode`, `isDgBlock`, `isReeferBlock`, `maxRows/Bays/Tiers`, `layoutX/Y/Width/Height`) — layout only | UI-ONLY | Drop the invented zones; if a map is wanted, draw the Platform blocks (PHASE2, see G-M05-03) | — | S |
| G-M05-03 | `/storage` | Slot grid with per-slot status available / occupied / repair / cleaning / reserved / blocked | No slot occupancy in Repair; `VisitDto.yardLocation` is free text; slot occupancy lives in the yard system (TOS) | PHASE2 | Phase 1: no slot map. Later (owner): group in-depot boxes by the block code at the start of `yardLocation`, colour by case / cleaning / hold | If wanted: a structured location on the visit (`yardBlockId`, `row`, `bay`, `tier`) set at STANDALONE depots and mirrored from the connector | L |
| G-M05-04 | `/storage` | Stats: total slots, available, in service, occupied | Counts of in-depot visits; open cases / cleaning jobs per depot | RESHAPE | Cards: boxes in depot, under repair (open case), in cleaning (open job), on hold (`activeHolds > 0`) | Add `GET /api/repair/intake/visits/summary?branchId=` (counts in depot / with open case / cleaning / holds) so cards do not depend on a capped list | S |
| G-M05-05 | `/storage` | Slot detail: equipment + customer; "View Details" | `VisitDto.containerNo`, `ownerPartyCode`, `linePartyCode`; `GET /intake/visits/{visitId}` (`events[]`, `holds[]`) | EXISTS | Row click opens the visit (or the equipment page with its "In depot" card, 04 G-M04-28) | — | S |
| G-M05-06 | `/storage` | "Assign Tank" on an available slot | `PUT /intake/visits/{visitId}/location` (`yardLocation`, `at`, `rowVersion`) — STANDALONE depots only | RESHAPE | "Set location" on a visit row, only when the depot's `yardSource` is STANDALONE; at TOS / connector depots the yard system moves boxes (read-only here) | — | S |
| G-M05-07 | `/storage` | "Check-in" button → `/storage/checkin` (page does not exist) | `POST /api/repair/intake/gate-in` (`GateInRequest`: `branchId`, `containerNo`, `isoCode`, `fullEmpty`, `inAt`, `conditionCode`, `gradeCode`, `ownerPartyCode`, `linePartyCode`, `yardLocation`, `clientRef`) — STANDALONE only | RESHAPE | "Gate in" dialog on this page, shown only for STANDALONE depots (`GET /api/repair/setup/depot-profiles` → `yardSource`); container number validated by Platform `GET /api/master/containers/validate/{containerNo}` | Document 409 / 422 (box already in depot, not STANDALONE) on gate-in | M |
| G-M05-08 | `/storage` | "Check-out" button → `/storage/checkout` (page does not exist) | `POST /intake/visits/{visitId}/gate-out` (`rowVersion`, `outAt`, `outMode`, `releaseRef`) — refused while a hold is active | RESHAPE | "Gate out" per row (STANDALONE), shows active holds that block it | Document the hold refusal (`code`) on gate-out | S |
| G-M05-09 | `/storage` | (not shown) condition / grade change | `PUT /intake/visits/{visitId}/condition` (`conditionCode`), `PUT /intake/visits/{visitId}/grade` (`gradeCode`) — STANDALONE only | MISSING (UI) | Inline condition / grade on STANDALONE depots (codes: Platform code lists) | — | S |
| G-M05-10 | `/storage` | (not shown) holds | `POST /intake/visits/{visitId}/holds` (`holdCode`, `reason`; mirrored to the yard system at CONNECTOR / GECKO_TOS), `POST /intake/holds/{holdId}/release` | MISSING (UI) | Hold / release per row; `mirrorStatus` shown when mirrored | — | S |
| G-M05-11 | `/storage` | Storage records `STO-2026-0001`: in date, out date, days on hold, per-diem rate (THB/day), total accrued | None in Repair. Storage / per-diem billing is the yard system's (TOS storage charges), not M&R | UI-ONLY | Drop per-diem accrual from M&R; show "days in depot" = today − `inAt` only **Owner 2026-11-30: per-diem dropped.** | — | S |
| G-M05-12 | `/storage` | Search equipment | `GET /intake/visits?containerNo=` (prefix) | EXISTS | Server search | (G-M05-01 `q`) | S |
| G-M05-13 | `/storage` | View toggle map / list / grid | — | RESHAPE | List only in phase 1 (grid / map = PHASE2 with G-M05-03) | — | S |
| G-M05-14 | `/storage` | Legend (emoji per slot status) | — | UI-ONLY | Drop with the slot map | — | S |

## API with no screen (this area)

- `POST /intake/gate-in`, `POST /intake/visits/{id}/gate-out`, `PUT /intake/visits/{id}/condition`, `/grade`, `/location` (STANDALONE depots).
- `GET /intake/visits/{id}` — events (`VisitEventDto`: gate, condition, survey, yard messages) and holds.
- Holds: place / release; `DepotHoldDto.mirrorStatus` (yard mirror).
- Depot profile `yardSource` (`GET /setup/depot-profiles`) — tells the page whether gate actions are allowed.
- Platform yard layout `GET /api/master/yards`, `/yards/{id}/blocks` (only if a map is wanted later).

## Ask the owner

1. **Keep a yard map in M&R at all?** Recommendation: replace it with an "In depot" list (visits); a map only later and only for STANDALONE depots.
2. **Per-diem storage** in M&R: drop (storage is billed by the yard system), or does a STANDALONE M&R depot need storage billing of its own?
3. **Structured yard location** (block / row / bay / tier) on the visit for STANDALONE depots — needed, or is free-text `yardLocation` enough?

## Contract defects found (this area)

- `GET /intake/visits` not paged and documents no 4xx; `GET /intake/visits/{id}` documents no 404.
- Gate-in / gate-out / condition / grade / location / holds document only 400 (not the "not STANDALONE", "already in depot", "hold active" refusals or their `code`).
- `PlaceHoldRequest` carries no `rowVersion`; `SetLocationRequest` / `SetConditionRequest` / `SetGradeRequest` make it optional.
