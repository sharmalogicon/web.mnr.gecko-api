# Repair (M&R): progress matrix and UI work plan (2026-12-21)

One page answering: what is built, what is left, and which UI prompts the UI team can run now and in parallel.
Details: backend `docs/backend-code/TODO_BACKEND.md`, gaps `docs/UI-integration/prompts/areas/BACKEND_GAPS_FROM_AREA_PROMPTS.md`,
UI method `docs/UI-integration/README.md`.

## 1. Where things stand

| Layer | State |
|---|---|
| Backend code | P0–P12 + D8 (access per depot) + gap batches 9–17 **done**. Branch `feat/repair-p0` (da4ad5a), merged into `release/azure-2026-12` (4b06ac3). Both **pushed**. Repair tests 227/227, Architecture 48, Revenue 315 |
| Contract (OpenAPI) | `openapi/repair-api.json` is current (batch 17). `openapi/platform-api.json` is **not** re-exported: 26-2 (`updatedAt` on user update) and 26-4 (typed provider catalogue) are described in prompt 35 only |
| Database | REPAIR_RUN 001–077 run **local only** |
| Azure | **Nothing deployed.** Needs REPAIR_RUN 049–077, the Repair API host and the release publish |
| UI | Foundation (prompt 01) done 2026-12-01 (`RESULT_01_FOUNDATION.md`, mock mode only). **No other RESULT file is in this repo**, so the state of prompts 02–35 is unknown here: the UI team should report it (see §4) |

## 2. Backend: what is left

| # | Item | Size | Status |
|---|---|---|---|
| 1 | Labour **overtime flag** (G-M13-02): `overtimeHours` / `isOvertime` on labour entries, REPAIR_RUN 077 | M | **done** batch 18 (UI prompt 36) |
| 2 | Re-export `platform-api.json` (26-2, 26-4) from the release branch | S | open |
| 3 | Upload form / query `ownerType` still plain strings in the OpenAPI (schema transformer reads DTO properties only) | S | open |
| 4 | Azure: REPAIR_RUN 049–077 + Repair API App Service + publish from a clean copy | L | waits for owner go |
| 5 | API keys for tenant admins (26-1) | M | **after go-live** (owner 2026-12-16) |
| 6 | P11 rest: guest access / SSO / embeds / white-label; the mail router | L | not started, not needed for go-live |
| 8 | **Accounting reports for M&R invoices / credit notes** (sales register, output VAT, credit-note register, AR aging): Revenue accounting reports do not read them; the 17 Repair reports are operational / management | M | later, after user feedback (owner 2026-12-21) |
| 9 | Backlog: test-due reminders, sublet margin report, estimate PDF as e-mail attachment; PTI / EMERGENCY charge codes for SCT / KORAKIT (tenant setup) | S–M | after user feedback |
| 7 | Known local test noise (not Repair): Identity RoleApiTests (local DB has `revenue.invoice.void`), Portal StatementTests | S | pre-existing |

## 3. Area matrix (backend vs UI)

Each area = one **area prompt** (12–27, written against the 2026-12-16 contract) **plus** the matching section of a **backend follow-up
prompt** (28–35: what the later batches added). Run both together.

| Area | Area prompt | Backend gaps closed | + follow-up prompt | Backend | UI |
|---|---|---|---|---|---|
| Repair board, cases, estimates | 12 | batch 9 + 10 (3d63ba6, e3267a6) | 28 | done | not reported |
| Work orders, my tasks, technicians | 13 | batch 9 + 10 + 18 | 28 + 36 | done | not reported |
| Survey, damage marks, checklists | 14 | batch 11 (fc67eb9) | 29 | done | not reported |
| Equipment / in depot (replaces storage) | 15 | batch 11 | 29 | done | not reported |
| Cleaning | 16 | batch 9 + 12 (5e6df90) | 30 | done | not reported |
| PTI (new screens) | 17 | batch 9 + 12 | 30 | done | not reported |
| Parts / stock | 18 | batch 13 (3da1dba) | 31 | done | not reported |
| Purchasing, vendor bills | 19 | batch 13 | 31 | done | not reported |
| Billing | 20 | batch 9 + 14 (8093f3d) + owner answer 1 | 32 + 33 (open / overdue shown) | done | not reported |
| Tariff: standard + contract (Revenue routes) | 21 | batch 15 (d846b62) | 33 | done | not reported |
| Vendor rate cards | 22 | batch 15 | 33 | done | not reported |
| Owner / lessor profiles | 23 | batch 15 | 33 | done | not reported |
| Modifications | 24 | batch 16a (6ab99e3) | 34 | done | not reported |
| Emergency incidents | 25 | batch 16b (34c5b91) | 34 | done | not reported |
| Settings, users, integration | 26 | batch 17 (da4ad5a) | 35 (26-1 after go-live) | done | not reported |
| Dashboard, reports, audit | 27 | batch 9 + 15 + 17 | 28 + 33 (recent activity widened) + 35 | done | not reported |

**Every area's backend is ready.** Nothing in the UI waits on the backend except API keys (26, after go-live).

## 4. UI prompts: the run order and what can go in parallel

All prompts are in `docs/UI-integration/prompts/` (area prompts in `areas/`). Rules shared by every area: `areas/UI_PROMPT_11_AREA_WIRING_INDEX.md`.

### Gate 0 — one person, in order, before anything else (shared foundation)

| Order | Prompt | Why it must go first |
|---|---|---|
| 0 | `UI_PROMPT_01_FOUNDATION.md` | done (RESULT_01) — re-check against the real API, it was mock-only |
| 1 | `UI_PROMPT_02` … `UI_PROMPT_09` | Typed enums, 409 / 422 codes, sorting, 204 deletes, download types, mock answers: every area builds on them |
| 2 | `UI_PROMPT_10_ACCESS_PER_DEPOT.md` | Permission seam ON (`can` / `canTenantWide` / …) + depot picker (`X-Branch-Id`): every area asks it |
| 3 | `areas/UI_PROMPT_11_AREA_WIRING_INDEX.md` §1 | `npm run api:types` on the **current** contract (batch 17), baseline `tsc` / tests / build green |
| 4 | `areas/UI_PROMPT_12` (+ 28 §12) | Cases: every other area links to a case. Do it first, then open the lanes |

### After gate 0 — parallel lanes (one developer / session each)

| Lane | Prompts, in order | Touches |
|---|---|---|
| A — Repair execution | 13 (+28, +36) | work orders, my tasks (tablet), technicians |
| B — Survey + equipment | 14 → 15 (+29) | surveys, damage marks, units, visits, holds |
| C — Cleaning + PTI | 16 → 17 (+30) | cleaning bays / jobs, PTI order + results |
| D — Parts → billing | 18 → 19 (+31) → 20 (+32, +33 billing part) | materials, stores, POs, receipts, vendor bills, billing |
| E — Tariff | 21 → 22 → 23 (+33) | Revenue tariff screens, vendor rate cards, owner profiles |
| F — Mod + emergency | 24 → 25 (+34) | modifications, incidents (mobile-first) |
| G — Settings | 26 (+35) | settings, users, integration / EDI admin |
| last | 27 (+28, +33, +35) | dashboard, reports, audit — links into every area, so after the others |

Up to **7 lanes** at once. Links between areas are fine before the target is wired (index §3: the link still goes to its route).

### Rules for running lanes side by side

1. **Shared files collide**: `src/lib/api/schema/` (generated), `src/lib/api/routes.ts`, the mock index (`src/lib/api/mock/`),
   `scripts/contract-check.ts`, the menu / route table. One person regenerates types (gate 0, step 3); lanes do **not** re-run `api:types`
   on their own. Merge shared files lane by lane, small commits.
2. One branch per lane off the gate-0 branch; merge back after each area's "done means" (index §4) passes.
3. Each area leaves `RESULT_<NN>_<AREA>.md`. That is how this matrix's UI column gets filled — please send them back.
4. Mock mode first; the real-API check needs the local backend on `release/azure-2026-12` (Repair API + platform host, SCT-TEST tenant).
5. If a page needs something not in the contract: hide it, `// GAP <prompt>-<n>`, list it in the RESULT file. Backend picks it up in the next batch.

## 5. Questions for the UI team

1. Which of prompts 02–10 are done? (No RESULT files for them here.)
2. Which area prompts (12–27) are started or done?
3. Where does the UI work live? `origin/main` of this repo was last changed 2026-05-20; the docs branch `docs/repair-backend-db` carries only RESULT_01.
