# UI prompt 01 — M&R foundation (API client, session, mock, shell)

Written 2026-11-30 for the UI session (repo `web.mnr.gecko-api`).
Contract: `docs/UI-integration/openapi/*.json` (export of 2026-11-30, platform 8509112; the `*.digest.md` files are for reading).
Gap rows: `docs/UI-integration/gaps/00-foundation.md`. Owner decisions: `docs/UI-integration/PHASE_C_DECISIONS.md` (#1–16 agreed 2026-11-30).

## Task

Build the foundation that every later screen batch uses. **Do not wire business pages in this task** (repair, survey, parts …): they keep
their synchronous in-memory repos until their own batch, and must look and work as today.

Work only in `src/`, `scripts/`, `package.json`, the lock file, `next.config.ts`, `.env.local.example` and `vitest.config.ts`. Do not edit
`docs/`, except to write `docs/UI-integration/prompts/RESULT_01_FOUNDATION.md` (step 12). Never touch the backend or a database.
Follow `CLAUDE.md` (no new inline styles, page shells, gecko classes, native `gecko-input` fields). If this prompt and the OpenAPI disagree,
**the OpenAPI wins**: say so in the result file. Never invent a field, route or status.

Baseline measured 2026-11-30: `tsc` clean, vitest 29/29, `check:design` 0 violations. Keep all three.

### Copy from Freight, do not reinvent

`../web.freight.gecko-api` has the same foundation working. Read these and adapt them (rename, Repair rules below), keeping `fetch` in ONE module:
`next.config.ts`, `src/lib/api/{client,problem,error-ui,types}.ts`, `src/lib/auth/{session.tsx,permissions.ts}`,
`src/lib/api/mock/{adapter,router,control,access}.ts`, `scripts/contract-check.ts`.
Freight is read-only for you. **Five things differ from Freight — do not copy them blindly:**

| Topic | Freight | Repair (this app) |
|---|---|---|
| Idempotency-Key | required on every POST | Repair has **no** idempotency support. Send no key, have no dev check for it. Disable the button while a POST runs; never auto-retry a POST after a network failure |
| 409 | always a `code` | `concurrency_conflict` (stale `rowVersion`), `duplicate`, or the service's own code (`OPEN_CASE_EXISTS`, `HOLD_ACTIVE` …); some plain rule refusals have **no** code (B-01 built 2026-12-01). See step 3 |
| X-Branch-Id | narrows branch routes | Do **not** send it. Depot filtering is the `branchId` query parameter |
| List parameters | `Page`, `PageSize`, `Search` | Repair lists: `page`, `pageSize`, `includeTotal` + their own filters, **no** `search`, **no** `sort`. Platform lists: `Page`, `PageSize`, `Search`, `IncludeTotal` |
| Server state | own cache and hooks | this repo already has `@tanstack/react-query` (unused today): use it instead of Freight's `cache.ts` / `hooks.ts` |

### 1. Environment and proxy

`.env.local.example`:

```
NEXT_PUBLIC_REPAIR_API_MOCK=1               # 1 = in-browser mock, 0 = real APIs
REPAIR_API_ORIGIN=http://localhost:5500     # Gecko.Repair.Api
PLATFORM_API_ORIGIN=http://localhost:5100   # Gecko.Api: /auth, /api/branches, /api/master, /api/revenue …
```

`next.config.ts` rewrites, in this order: `/api/repair/:path*` → Repair; `/api/:path*` → Platform; `/auth/:path*` → Platform. Copy
`resolveOrigin()` (https required in production). Add `npm run dev:https` (`next dev --experimental-https`): the refresh cookie is
HttpOnly, Secure, SameSite=Strict, Path=/auth, so real-API work runs over https.
The mock loads through a dynamic `import()` only when the variable is `1`. A build with the variable unset uses the real API.

### 2. Types

- Add dev dependency `openapi-typescript` and `npm run api:types` → `src/lib/api/schema/{repair,platform}.ts` from
  `docs/UI-integration/openapi/`. Generated files are committed and never edited by hand.
- Page code takes DTOs from the generated schema (`R<'CaseDto'>`, `P<'MeResponse'>`). No hand-written DTO when a schema exists.
- The export types numbers as `integer | string` / `number | string` (the server sends JSON numbers). One helper inside `R<>` / `P<>`
  narrows those to `number` — only where the schema says integer or number; real strings stay strings.
- `PagedResult<T>` = `{ items, page, pageSize, totalCount, totalPages, hasMore, nextCursor? }`. Server default 50, maximum 200.
  With `includeTotal=false`, `totalCount` is only a lower bound: ask for the total on page 1, keep it, use `hasMore` after that.
- These 24 Repair lists are paged; **every other Repair list is a plain array**: `/cases`, `/estimates`, `/work-orders`, `/surveys`,
  `/units`, `/units/expiring`, `/intake/visits`, `/cleaning/jobs`, `/pti/jobs`, `/modifications`, `/incidents`, `/charges/items`,
  `/charges/releases`, `/parts/materials`, `/parts/purchase-orders`, `/parts/receipts`, `/parts/stock`, `/parts/stock/ledger`,
  `/parts/stock-documents`, `/vendor-bills`, `/vendor-rate-cards`, `/edi/inbound`, `/integration/inbound`, `/integration/outbound`.
  Two client functions (`listPaged`, `listAll`); no guessing at run time. (`GET /audit/activities` has its own cursor shape: not in this task.)

### 3. API client and errors (G-M00-09, -30, -37)

- Access token in memory only. It lives 15 minutes; refresh before expiry and once on a 401 (single flight), then retry the request once; a
  second 401 ends the session. Two tabs refreshing at once is normal (one is refused): retry the refresh once after a short wait before signing out.
- Never decode the JWT. User and modules come from `GET /auth/me`.
- `ApiError` from problem+json: `status`, `title`, `detail`, `errors`, `code`, `reference` (5xx), `retryAfter`. Show only what the server
  sent; remove every use of `placeholderCorrelationId`.
- 409 by `code` (B-01, built 2026-12-01): `concurrency_conflict` → "changed by someone else" with **Reload**, keeping what the user typed.
  `duplicate` → show `title` (and `detail`) above the form, no Reload needed: the user changes the value. Any other code, or no code = a rule
  refused it → show `title` / `detail`. Never decide by the text of the title.
- 422 (`STATE`, `TRANSITION`, `SHORT` …): show `title`. 400: messages beside their fields (camelCase JSON paths such as `lines[0].qty`);
  messages with no matching field go above the form. 403: "You do not have permission for this", no sign-out. 404: not-found state.
  429: "try again in N s" from `Retry-After`. 5xx: `reference`, with copy.
- Success is any 2xx; a DELETE may answer 200 or 204 without a body (G-M00-32). Writes send back the `rowVersion` they read: in the body
  of PUT / POST actions; as `?rowVersion=` on a DELETE when the OpenAPI lists that parameter.
- Downloads: blob + name from `Content-Disposition`.

### 4. Session (G-M00-01…04, -10, -11)

- Provider in the root layout: `POST /auth/refresh` → `GET /auth/me` → `modules` must include **`REPAIR`** →
  `GET /api/branches`. States: loading, authenticated, anonymous, offline ("cannot reach the server", Retry), noModule ("M&R is not part of
  your subscription", Sign out). If `/api/branches` answers 403, sign-in continues without branch names.
- Sign-out: `POST /auth/logout`, clear react-query, tell the other tabs (`BroadcastChannel`), go to `/login`.
- `/login?next=` returns to the page asked for. Accept only a same-app path: starts with one `/`, not `//` and not `/\`.

### 5. Permissions — OFF for now, keep the seam (owner 2026-11-30)

Role-based access is **not implemented in the UI in this phase**; it comes later (`docs/UI-integration/FUTURE_PERMISSIONS.md`). Every signed-in
user of a tenant with the REPAIR module sees every menu, page and button. Build only the place where it will plug in:

- One file `src/lib/auth/permissions.ts`: `PERMISSIONS_ENABLED = false`, plus `can(code)`, `canAnywhere(code)` and `platformCan(code)`, which
  return `true` while it is `false`. Mark it `// LATER: role-based access`. No other file reads the switch.
- `NAV` and the route table carry the permission code of step 7 as data; menu and guard ask `can*()`, and so do the buttons of later batches
  (`can('repair.…') && …`, real codes only). The later work then stays in this one file.
- Do **not** call `GET /api/repair/access` now. Do not build permission matrices or per-role landing pages.
- **The server still checks permissions.** Keep the 403 handling of step 3: a refused call shows its message, the page stays usable.
  Business rules (maker is not the approver, status rules) are not permissions: always show what the API answers.

### 6. Depot picker (G-M00-16)

Top bar, left of the search. Options = all active branches of `/api/branches` (read every page of that list), from one function
`depotOptions()` so the later permission work can limit it. "All depots" is always offered. Remember the choice per user in localStorage (drop it
if the branch is gone). `useDepot()` → `{ branchId: string | null, branch, branches, timeZone }` (null = all depots); `timeZone` = the branch's `timezone`, else
`Asia/Bangkok`. `branchId` is part of every query key, so changing the depot refetches.

### 7. Shell (G-M00-12…22)

- `NAV` gets a permission per entry (data for later; every entry shows now, step 5). Do not add a link
  to a page that does not exist: each batch adds its own (decision 7: `/work-orders`, `/my-tasks` come with batch 02).

| Entry (today's routes stay) | Permission (not enforced yet) |
|---|---|
| Dashboard `/dashboard` | `canAnywhere('repair.report.view')` |
| All Equipment | `repair.unit.view` |
| Tariff: standard, liner / contract, surcharge, simulator, history, rate-card and customer-rate pages | `platformCan('revenue.tariff.view')` |
| Tariff: vendor pages | `repair.vendor_rate.view` |
| Tariff overview | either of the two |
| Survey Register / New Survey | `repair.survey.view` / `repair.survey.manage` |
| Cleaning Register / New Cleaning | `repair.cleaning.view` / `repair.cleaning.manage` |
| Repair Register / New Repair | `repair.case.view` / `repair.case.manage` |
| Storage Register (becomes "In depot" in its batch, decision 8) | `repair.intake.view` |
| Emergency Register | `repair.incident.view` |
| Modification Register / New | `repair.modification.view` / `repair.modification.manage` |
| Parts Catalogue / New Part | `repair.part.view` / `repair.part.manage` |
| Billing Register | `repair.charge.view` |
| Settings: Profile, Language, Display, Notifications, Company | everyone |
| Settings: Users | `platformCan('admin.user.manage')` |
| Settings: Configuration (`/settings`) | `repair.setup.manage` (others land on Profile) |
| Settings: Integrations | `repair.integration.view` |

- The same table drives a route guard in `AppShell` that lets everyone through for now (longest matching path; a detail page inherits its register's permission; an `/edit` page needs
  the area's manage permission: `repair.unit.manage`, `repair.vendor_rate.manage`, `platformCan('revenue.tariff.manage')`). An app route
  that is in no row fails a test instead of opening silently. Entries written as a bare code use `can(...)`.
- After sign-in without `next`: `/dashboard`.
- Wordmark: `GET /api/master/company?branchId=` `shortName ?? nameEn` under GECKO; with "All depots", or on 404, show "M&R".
- User block: name and initials from `/auth/me` (`firstName` may hold the whole name: never split Thai names), first role as text
  (`REPAIR_MANAGER` → "M&R Manager"; drop anything after `@`). No "John Doe".
- Breadcrumb / title: a page sets its record number with `useShellTitle('CASE-…')`; a guid is never shown.
- **Hide** the bell (decision 3). **Drop** Help. Language button opens `/settings/language`. Theme and collapse stay, remembered in localStorage.
- Search (decision 4): placeholder "Search container no.", Ctrl+K / ⌘K focuses, Enter searches. Upper-case, strip spaces and dashes, at least
  4 characters. `GET /api/repair/cases?containerNo=<prefix>&pageSize=10` (with `branchId` when a depot is chosen) and
  `GET /api/repair/units/by-container/{no}` (404 = no unit, not an error). If one answers 403, only that half stays empty. Dropdown: the unit, then
  cases (`caseNo`, container, status). **No** format or check-digit validation (TOS accepts any format; decision 15: forms warn, never block). Results show
  data without a link until the case and unit pages are wired (`// LATER batch 02 / 04`).

### 8. Sign-in pages (G-M00-01…08, -23)

- `/login`: field "E-mail or user name" (`type="text"`, autocomplete `username`), password. Keep the language choice (browser only). Drop
  "Remember me" and the invented testimonial. 401 shows the server's title. 403 with `code: "password_change_required"` → step "Choose a new
  password" (current, new, confirm; 6–18 characters) → `POST /auth/password/expired` → signed in; 400 → `errors.newPassword` under the field.
  The body field is called `email` even when a user name is typed.
- `/forgot-password` (decision 1): text "Ask your administrator to reset your password" and a link back. No form.
- `/` (decision 2): signed in → the landing page of step 7, else `/login`. Delete the marketing page and the components only it used.

### 9. Mock = the API (G-M00-31, owner 2026-11-28)

- `mockFetch(url, init)` answers a `Response` with real status, headers and problem+json. It sits below the client, so client, session and
  error handling run the same code in both modes. An unknown route → 501 problem; never a silent empty list.
- It enforces what the API enforces: Bearer token, 15-minute expiry, refresh (kept in module state + sessionStorage flag so a reload stays signed in; the flag
  is a mock user name, never a token), stale `rowVersion` → 409 `concurrency_conflict`, missing
  `rowVersion` → 400 `errors.rowVersion`, paging clamp 1–200.
- It does not check permissions; keep one function `mockAllows(user, route)` that returns `true` (`// LATER: role-based access`).
- Guids, opaque base64 `rowVersion`, times with +07:00. Thai-depot style data; no real customer or person names.
- Routes of this task: `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`, `/auth/password/expired`, `/api/branches`,
  `/api/master/company`, `/api/repair/cases` (list), `/api/repair/units/by-container/{containerNo}`. At least 2 depots
  and 60 cases (so paging shows).
- Mock users (password `Mock#2026`, mock only):

| User | Use |
|---|---|
| `owner` | normal sign-in |
| `manager` | a second person, for rules where maker and approver must differ |
| `expired` | login answers 403 `password_change_required` |
| `nomodule` | no REPAIR module |

- Dev toolbar (mock mode only): switch user, latency, "next call answers 401 / 403 / 409 / 500 / offline".

### 10. Shared components for the batches

- `DataTable`: server paging (`page`, `pageSize`, `totalCount`, `hasMore`; sizes 20 / 50 / 100 / 200). In server mode click-to-sort is **off**
  (`// GAP G-M00-25`) and row selection is off unless the page asks. Existing callers keep working unchanged.
- `StatusBadge`: new `recordType` + API value; unknown value → grey badge with the raw text. Old lower-case use stays until its page's batch.
  Seed: case `OPEN ESTIMATING AWAITING_APPROVAL APPROVED IN_REPAIR COMPLETED CLOSED DECLINED AS_IS SCRAP CANCELLED`; survey `DRAFT COMPLETED
  SUPERSEDED CANCELLED`; work order `PLANNED RELEASED IN_PROGRESS ON_HOLD AWAITING_QC COMPLETED CANCELLED`; visit `IN_DEPOT OUT CANCELLED`;
  estimate: take the list from `ck_estimate__status` in `docs/database/10_gecko_repair/12_est.sql`.
- `PriorityBadge`: case / cleaning / PTI use `NORMAL URGENT EXPRESS` (decision 6); a **work order uses `LOW NORMAL HIGH URGENT`**: two maps.
- `ErrorState` takes an `ApiError`: title, detail, and `code` / `reference` only when present.
- `RefreshButton` refetches when given a handler. `ExportButton` downloads when given a download function. Legacy callers unchanged.
- Formatters: date / time in the depot's zone; money in its own `currencyCode` (never a fixed ฿ or $).
- One async-repo example for the batches to follow: `src/lib/repos/http/cases.ts` with `list(query)` (paged), used by the search. Delete the old
  example `src/lib/repos/http/equipment.ts`. Mark the old sync repos `LEGACY until its batch` in `repos/index.ts`.

### 11. Tests (vitest, inside `npm test`)

1. Client: single-flight refresh, 401 retry once, second 401 ends the session, 409 with and without code, 429 `Retry-After`, 204 and empty 200, no POST auto-retry.
2. Permission seam: with the switch off every NAV row shows and every route opens; only `permissions.ts` reads the switch; every `src/app/**/page.tsx` route has a permission row or is public.
3. `next=`: `//evil`, `/\evil` and `https://evil` are refused.
4. Paging helpers: `includeTotal=false`, `hasMore`, clamp.
5. Contract: every mock answer, and any hand-written API type, conforms to the OpenAPI schema (port `conforms()` from `contract-check.ts`).
6. The 24 routes of step 2 answer `PagedResultOf…` in the OpenAPI and no other Repair GET does (fails when the contract changes).
7. Source check: `fetch(` only in the API client; no token in localStorage / sessionStorage; the mock is never imported statically.

### 12. Done means

- `npx tsc --noEmit`, `npm test`, `npm run lint` (separate old findings from new), `npm run build` with the mock variable `1` and `0` (no mock
  fixture in the client chunks of the `0` build).
- Click through in mock mode with every mock user. Every one of today's pages still opens for `owner`, except `/` and `/forgot-password` as decided.
- If the local APIs run (Platform 5100, Repair 5500), sign in as the SCT-TEST owner (local test tenant; ask the owner for the password), then
  check reload (session restored), depot picker, search and sign-out. If they do not run, write "real API not checked". Never use a real customer's login.
- Write `docs/UI-integration/prompts/RESULT_01_FOUNDATION.md`: what was built per step, the commands with their output, what was not done, and
  **new backend gaps** (proposed id, route, what is wrong, what the page does meanwhile). Do not commit or push unless the owner asks.
