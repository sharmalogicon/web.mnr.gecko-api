# Role-based access — BACKEND BUILT 2026-12-16 (D8), UI = prompt 10

**2026-12-16 (owner: "do both B-02 and B-04"):** B-02 and B-04 are built in the backend (platform `feat/repair-p0`, merged into
`release/azure-2026-12`; local only). A depot grant now works on the per-depot Repair routes (lists hold the caller's depots, another depot's
record = 404, a write naming another depot = 403, `X-Branch-Id` narrows); setup / codes edit / integration / client depots / owner profiles /
master edits / EDI replies stay tenant-wide. B-04: gecko_identity 74 (REPAIR_RUN 076) gives REPAIR_ESTIMATOR tariff view + manage,
REPAIR_MANAGER view + manage + approve, REPAIR_SUPERVISOR view; Repair-tariff reads open for a depot grant. The UI switch-on is
`prompts/UI_PROMPT_10_ACCESS_PER_DEPOT.md`. Design brief: `D:\SHARMA\PROJECT\gecko\agent-work\repair\BRIEF_D8.md`.
The rest of this file is the original plan (kept for the UI rules and mock users).

## Original plan — LATER (owner 2026-11-30)

Owner: "skip the role based access rights or permissions … in the future we shall implement … keep a room for it."
Nothing here is built now. The foundation prompt leaves the seam (its step 5); this file keeps the design so it is not lost.

## What stays as it is

- The server keeps its permission checks (nothing is opened up) and its tenant isolation. The UI just does not hide anything.
- Until this is built, M&R users need a **tenant-wide** role that covers their work; otherwise the API answers 403 on a button they can see.
- Do not count on depot separation: a user who may read a record list sees every depot. `branchId` on a list is a filter, not a right.
- New backend routes still declare their `repair.*` permission.

## To do when it starts

1. Backend B-02: branch door on the routes, per-record check, lists limited to the caller's branches, tests.
2. Backend B-04: which REPAIR roles get `revenue.tariff.view / manage / approve`
   (suggested: estimator view + manage, manager view + manage + approve; not confirmed).
3. UI: load `GET /api/repair/access`, fill in `src/lib/auth/permissions.ts`, switch it on; depot options from the user's branches;
   landing page = first visible entry; `mockAllows`; permission tests per mock user.

## Design kept from the first version of the foundation prompt (not active; "step" numbers are that prompt's)

### UI rules

`GET /api/repair/access` → `permissions[] { permission, allBranches, branchIds[] }`: all 56 `repair.*` codes, listed even when not held (not held =
`allBranches` false and `branchIds` empty).

**Today most Repair routes open only for a tenant-wide grant** (`allBranches: true`). A user who holds a permission at one depot only gets 403
(backend item B-02). What already opens for a depot-only grant: `/reports*` and `/dashboard/kpis` (`repair.report.view`), `/attachments*` and
`/damage-marks*`. So:

- `can(permission)` = `allBranches`. Use it for menus, pages and buttons.
- `canAnywhere(permission)` = `allBranches || branchIds.length > 0`. Use it only for the four groups above.
- Both live in one file marked `// GAP B-02`, so the later switch is one line. Pages never read `permissions[]` themselves.
- `platformCan(code)` reads `permissions` of `/auth/me` (`revenue.tariff.*`, `admin.*`, `mdm.*`).
- A page opened by URL without permission shows the "no permission" state, not a redirect. Hiding is for convenience; the API decides.

### Mock users

- Mock users (password `Mock#2026`, mock only). `owner`: all 56 codes + `revenue.tariff.view/manage/approve` + `admin.user.manage`.

| User | Grants (tenant-wide unless said) |
|---|---|
| `owner` | everything |
| `manager` | all `repair.*` + `revenue.tariff.view` |
| `surveyor` | case, survey, pti: view + manage; unit, code, intake: view; `repair.intake.gate` |
| `technician` | `repair.labour.record`, `repair.work_order.view`, cleaning and pti: view + manage |
| `store` | `repair.work_order.view`, part view + manage, stock receive / issue / count / adjust, `repair.purchase.view`, `repair.report.view` |
| `depotmgr` | as `manager`, but at ONE depot only (shows GAP B-02: dashboard visible, case list not) |
| `expired` | login answers 403 `password_change_required` |
| `nomodule` | no REPAIR module |
