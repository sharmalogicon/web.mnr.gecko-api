# UI prompt 23 — Owner profiles (liner / lessor rules)

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Goal: a screen for the Repair **owner profiles** — the non-price rules of a
box owner (liner, lessor, other): how estimates are coded and sent for approval, the auto-approve limit, when work is billed, estimate
currency and validity, photo and joint-survey demands. Today no page shows them.
Order: area prompt 23 of 12–27 (after 22 vendor rate cards). Run prompt 11 (index) first.
**Depends on:** prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules), prompts 02–10 done, prompt 21 (contract detail links here).

Contract: `docs/UI-integration/openapi/repair-api.json` (+ digest: `/api/repair/owner-profiles`). Gap rows: `gaps/11-tariff.md` G-M11-66 and
"API with no screen". Owner decisions: `PHASE_C_DECISIONS.md` #10 (a liner agreement = CONTRACT prices + owner rules; party kind comes from
here), #38 (**an owner profile does not pin a tariff**: no schedule field, pricing picks the payer's contract, else the standard tariff).

**Where it lives.** The backend keeps owner profiles under Repair setup and edits are tenant-wide, so they could sit in Settings (prompt 26).
They are placed in the Tariff menu as **"Owner rules"** because the contract list filters by `ownerKind` and the contract detail links to them.
If prompt 26 is run first, it must not add a second owner-profile page.

## 1. Scope

### Pages to add

| Path | What |
|---|---|
| `src/app/tariff/owners/page.tsx` | List of profiles: one row per owner, tenant-wide profile + depot overrides under it |
| `src/app/tariff/owners/new/page.tsx` | Create a profile (tenant-wide or for one depot) |
| `src/app/tariff/owners/[ownerProfileId]/page.tsx` | Detail with Edit (in place, same page) and Remove |
| `src/lib/repos/http/owner-profiles.ts` | Async repo, schema types |
| `src/components/tariff/OwnerProfileForm.tsx` | One form for create and edit |

### Pages to change

| Path | Change |
|---|---|
| `src/lib/auth/nav.ts` | Tariff menu entry "Owner rules" → `/tariff/owners`; route rows for `/tariff/owners`, `/new`, `/[ownerProfileId]` |
| `src/app/tariff/page.tsx` (hub, prompt 21) | Tile "Owner rules" with the profile count |
| `src/app/tariff/contracts/[scheduleId]/page.tsx` (prompt 21) | "Owner rules" box: the profile of `customerPartyCode` (tenant-wide, plus the depot override when the contract has a depot): channel, auto-approve limit, billing trigger, coding; link to the profile, or "No owner rules — tenant defaults apply" + "Add" (opens `/tariff/owners/new?party=<code>`) |

Nothing to drop: no page shows profiles today.

## 2. Data

### 2.1 List — `/tariff/owners`

`GET /api/repair/owner-profiles?ownerPartyCode=&branchId=` → `OwnerProfileDto[]` (**plain array**, not paged; a tenant has tens of owners).
Load once, filter and sort in the browser: search (party code / name), kind (`LINER`, `LESSOR`, `OTHER`), channel, depot, "Active only".
`?party=<code>` in the page URL pre-fills the search (link from the contract detail).

Group by `ownerPartyCode`: the tenant-wide row (`branchId` null, "All depots") first, then the depot overrides (branch name). Columns:
party (code + name from `GET /api/master/parties?search=<code>`, cached), kind, `codingRequirement`, `approvalChannel` (+ `ediPartnerCode`
or the e-mail count), `autoApproveLimit` + `autoApproveCurrency` ("—" when none), `billingTrigger`, `estimateCurrencyCode`,
`estimateValidityDays`, photos / joint survey ticks, active.

### 2.2 Create — `/tariff/owners/new`

`POST /api/repair/owner-profiles` `SaveOwnerProfileRequest` → **200** `OwnerProfileDto`, then open its detail.
409 (with `code: duplicate`) "<code> already has a profile in this scope. Change that one instead." → show it with a link to the existing
profile (look it up with `?ownerPartyCode=&branchId=`).

### 2.3 Detail and edit — `/tariff/owners/[ownerProfileId]`

`GET /api/repair/owner-profiles/{ownerProfileId}` → `OwnerProfileDto`; 404 → not-found state. Title = party code + name, badge = kind, depot
or "All depots". Edit opens the same form in place: `PUT /api/repair/owner-profiles/{id}` `SaveOwnerProfileRequest` + `rowVersion` →
`OwnerProfileDto`. **Owner and depot are fixed** after create: show them read-only (send the stored values). 409 `concurrency_conflict` →
Reload keeping what was typed.
Remove: `DELETE /api/repair/owner-profiles/{id}?rowVersion=` → 204, back to the list. Confirm text: "The owner falls back to the tenant
defaults" (for a depot override: "… to its tenant-wide profile").

### 2.4 Form fields and the server's rules

| Field | Values / rule (400 on the field otherwise) |
|---|---|
| `ownerPartyCode` | required, ≤ 20; an **active** party (party search `GET /api/master/parties?search=`). Create only |
| `branchId` | null = all depots, or one depot (depot picker). Create only. A depot override beats the tenant-wide profile for that depot |
| `ownerKind` | `LINER`, `LESSOR`, `OTHER` (generated enum) |
| `codingRequirement` | `CEDEX_REQUIRED` (location, component, damage and repair codes on every estimate line) or `DESCRIPTION_ALLOWED` |
| `approvalChannel` | `EDI`, `PDF_EMAIL`, `PORTAL`, `PHONE` |
| `ediPartnerCode` | EDI only and then required: A–Z, 0–9, `_`, ≤ 30 (e.g. MAERSK). Any other channel must send none. EDI forces `CEDEX_REQUIRED`: when EDI is picked, set coding to CEDEX_REQUIRED and lock it |
| `approvalEmails[]` | valid addresses, ≤ 120 chars each, ≤ 1,000 chars together, duplicates dropped. `PDF_EMAIL` needs at least one. Chip input |
| `billingTrigger` | `ON_APPROVAL` (default) or `ON_COMPLETION`. Hint: "ON_COMPLETION owners get no after-hours surcharge at work start" (prompt 08) |
| `autoApproveLimit` + `autoApproveCurrency` | both or neither (error on `autoApproveCurrency`); limit 0–999,999,999,999; currency 3 letters. Hint: "An estimate within the limit is approved automatically" |
| `estimateCurrencyCode` | optional, 3 letters (estimates in this currency, prompt 09 row 1) |
| `estimateValidityDays` | optional, 1–365 |
| `requiresPhotos` | default true; `requiresJointSurvey` default false |
| `isActive` | default true |
| `remarks` | optional |
| `rowVersion` | on PUT |

No tariff / schedule field (#38: a profile does not pin a contract). Map 400 `errors` keys (camelCase) to the fields above.

## 3. What a profile changes elsewhere (show as hints, build nothing here)

- Estimates: sending to a `PDF_EMAIL` owner e-mails the PDF to `approvalEmails`; `EDI` sends through the partner; auto-approve under the limit;
  validity days; estimate currency (prompts 02, 09, 12).
- Charges: `billingTrigger` decides when a repair becomes billable (prompt 20).
- Tariff: `ownerKind` feeds the party-kind filter of the Contract tariffs list (prompt 21).

## 4. Permissions and depot scope (prompt 10)

- Read (list, detail, the box on the contract detail): `can('repair.estimate.view')` — the routes accept a depot grant.
- Create, edit, remove: `canTenantWide('repair.owner_profile.manage')` (owner profiles are tenant-wide: a depot grant gets 403). Hide New /
  Edit / Remove otherwise.

## 5. Mock

- Fixtures (`src/lib/api/mock/fixtures.ts`): 5 profiles — MAERSK-like LINER on EDI (tenant-wide) + a depot override with a lower
  auto-approve limit; a LESSOR on PDF_EMAIL with 2 addresses and `ON_COMPLETION`; an OTHER on PHONE, inactive; a LINER on PORTAL. Party codes
  must exist in the mock parties used by prompt 21's contracts.
- Routes: list (two filters), get (404), create (200; 409 `duplicate` for the same owner + scope), PUT (owner / depot unchanged, rowVersion,
  409 `concurrency_conflict`), DELETE (`?rowVersion=`, 204), all §2.4 rules as 400 with the same keys and texts, prompt 10 rule (403 on writes
  for `depotmgr`).
- `scripts/contract-check.ts` covers the five routes.

## 6. Tests, then acceptance checks

Tests: EDI locks coding to CEDEX_REQUIRED and asks for a partner; PDF_EMAIL needs an address; limit without currency is refused before
sending; grouping tenant-wide + overrides; contract-detail box picks the depot override when the contract has that depot.

**Mock mode** (`manager`, then `depotmgr`):
1. Tariff menu → Owner rules: 4 owners, one with a depot override grouped under it; kind filter LESSOR leaves one.
2. New: LINER, channel EDI without a partner → error on the partner; add `ACME_EDI` → saved; opening it shows CEDEX_REQUIRED.
3. New for the same owner and scope → 409 with a link to the existing profile.
4. Edit the lessor: remove both e-mails with PDF_EMAIL → error; switch to PHONE → saved.
5. Add a depot override for the liner with limit 500 THB → listed under the liner.
6. Remove the override → 204, gone; the tenant-wide row stays.
7. Contract tariffs → the liner's contract → "Owner rules" box shows the EDI channel and links here; a contract of a party without a profile
   shows "Add".
8. As `depotmgr`: list opens, no New / Edit / Remove.

**Real API** (local backend, SCT-TEST, REPAIR_MANAGER): steps 2–7. Write `RESULT_23_OWNER_PROFILES.md`.

## 7. Out of scope / later

Owner-specific tariff pinning (#38: no). Per-owner damage / repair code maps (integration, prompt 26). History tab (gap 23-1).

## 8. Backend gaps found

| # | Gap | Effect in the UI |
|---|---|---|
| 23-1 | No per-record audit route for owner profiles (actions `OWNER_PROFILE_CREATED / _CHANGED / _REMOVED` are written) | No History tab; reachable only through `GET /api/repair/audit/activities` (filters undeclared, untyped page) |
| 23-2 | Create answers 200, not 201 | Treat any 2xx as created |
| 23-3 | No `ownerKind` / `q` filter on the list (array) and no batch read by several party codes | Fine for tens of owners; prompt 21's kind filter must load all profiles |
