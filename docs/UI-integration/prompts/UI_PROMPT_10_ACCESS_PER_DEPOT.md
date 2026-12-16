# UI prompt 10 — role-based access ON, per depot (D8: B-02 + B-04, 2026-12-16)

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Run it **after** prompt 09. Backend: platform branch `release/azure-2026-12`
(D8 merged), local only, not deployed. Contract: `D:\SHARMA\PROJECT\gecko\agent-work\repair\repair-api.d8.json` (same routes and shapes as
`repair-api.batch8.json`; only route summaries / documented answers changed).

Same rules as prompts 01–09 (only `src/`, `scripts/`, `package.json`, the lock file and `docs/UI-integration/openapi/`; the OpenAPI wins over
this prompt; do not commit). This prompt **switches on** the permission seam of prompt 01 step 5 (`docs/UI-integration/FUTURE_PERMISSIONS.md`).

## What the backend does now

- **B-02 — a depot grant works.** A repair permission held at some depots only (a branch-scoped role) now opens the per-depot routes: cases,
  surveys, estimates, work orders, labour, QC, cleaning, PTI, modifications, incidents, intake / gate, units, codes (read), parts (read),
  stock, purchasing, receipts, charges, vendor bills, vendor rate cards (read), attachments, damage marks, reports, record audit trails.
  - Lists hold only the caller's depots for that permission; `?branchId=` of another depot answers an empty list.
  - Another depot's record by id answers **404** (as another tenant's); a write that names another depot (`branchId` in the body) **403**
    "That branch is outside your access.". A depot the user may only view: its records read, writes answer 404.
  - `X-Branch-Id: <branch>` (the header depot switcher) narrows a depot user to that depot; it never widens anything.
  - **Still tenant-wide only** (a depot grant answers 403): setup (depot profiles, number series, settings, labels, approval policies, labour
    cost rates), code / standards edits, technician edits, vendor rate card edits, integration (connectors, code maps, webhooks, API clients,
    queues), client depots, owner profiles, material / store / bin master edits, EDI replies (view / resolve).
- **B-04 — tariff rights for M&R roles** (gecko_identity 74): REPAIR_ESTIMATOR `revenue.tariff.view` + `manage`, REPAIR_MANAGER view +
  manage + `approve`, REPAIR_SUPERVISOR view. Repair-tariff rates / surcharges reads and the price check (`/api/revenue/container-repair-tariffs`)
  open for `revenue.tariff.view` held at any depot; tariff edits and approval stay tenant-wide.

## Task

1. **Contract.** Copy `repair-api.d8.json` over `docs/UI-integration/openapi/repair-api.json`, run `python docs/UI-integration/openapi/_digest.py`
   and `npm run api:types`.
2. **Load access.** After sign-in (and on refresh / branch switch) call `GET /api/repair/access` once:
   `permissions[] { permission, allBranches, branchIds[] }` for all 56 `repair.*` codes. Keep it in the session next to `/auth/me`.
3. **`src/lib/auth/permissions.ts`:** `PERMISSIONS_ENABLED = true`; remove the `// GAP B-02` limit:
   - `can(code)` = the permission held tenant-wide **or at the current header depot** (when a depot is picked); with "All depots" picked, held
     anywhere. Use it for menus, pages and buttons of the per-depot areas above.
   - `canTenantWide(code)` = `allBranches`. Use it for every tenant-wide area above (setup, codes edit, integration, client depots, owner
     profiles, material master edit, technician edit, vendor rate card edit, EDI replies).
   - `canAnywhere(code)` stays (held anywhere) for reads that list several depots (dashboard, reports).
   - `platformCan(code)` reads `/auth/me` `permissions` and `branchPermissions` (`revenue.tariff.*`: view held anywhere opens the Repair
     tariff pages and the price check read-only; manage / approve need it tenant-wide).
   Pages never read `permissions[]` themselves.
4. **Depot pickers** (`depotOptions()`, the header switcher, every "Depot" field of a create form): only the depots the user may act at for
   that page's permission (all of them for a tenant-wide grant). "All depots" is offered only when the user covers more than one.
5. **Landing page** = the first NAV entry the user may open; a page opened by URL without permission shows the "no permission" state (not a
   redirect). Keep the 403 handling: the API still decides.
6. **Mock.** `src/lib/api/mock/access.ts` answers `/access` per mock user (FUTURE_PERMISSIONS.md table: owner, manager, surveyor, technician,
   store, depotmgr = manager at ONE depot, expired, nomodule). The mock router applies the same rules as the API: lists filtered to the
   user's depots, another depot's record 404, a create at another depot 403, tenant-wide areas 403 for `depotmgr`.
7. **Tests.** One permission test per mock user: what shows in NAV, one allowed and one refused action; `depotmgr` sees only its depot's cases
   and cannot open setup.

Report as before: files changed, what was checked against the mock, anything the API answered differently from this prompt.
