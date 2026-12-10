# Result 01 — M&R foundation

Done 2026-12-01 in `web.mnr.gecko-api`, branch `docs/repair-backend-db`. Committed on the owner's word, not pushed. **Real API not checked**: ports 5100 and 5500
were not answering. Everything below was checked in mock mode.

**The prompt changed while this ran** (file time 09:53, B-01 marked built). The code follows the newer text: 409 is decided by `code`. The
B-01 backend code was read in the platform working tree, where it is **not committed yet**. Against a backend without B-01, a stale
`rowVersion` shows the server's title without a Reload button.

## Built, per step

| Step | What | Where |
|---|---|---|
| 1 | Rewrites, `resolveOrigin`, `dev:https`, env example | `next.config.ts`, `.env.local.example`, `package.json` |
| 2 | `openapi-typescript`, `api:types`, generated schemas, `R<>` / `P<>`, `PagedResult`, 24 paged routes, `listPaged` / `listAll` | `src/lib/api/{types,routes,paging}.ts`, `schema/` |
| 3 | Client, `ApiError`, error texts, 400 split, form alert with Reload and copy of the reference | `src/lib/api/{client,problem,error-ui}.ts`, `components/ui/ApiErrorAlert.tsx` |
| 4 | Session provider and gate, cross-tab sign-out, `next=` | `src/lib/auth/{session.tsx,next-path.ts}`, `components/layout/providers.tsx` |
| 5 | Permission seam, off | `src/lib/auth/permissions.ts` |
| 6 | Depot picker, `useDepot()`, `depotOptions()` | `src/lib/auth/depot.ts`, `components/layout/depot-picker.tsx` |
| 7 | NAV and route table with permissions, guard, wordmark, user block, `useShellTitle`, container search | `src/lib/auth/nav.ts`, `components/layout/{app-shell,container-search}.tsx`, `src/lib/shell-title.ts` |
| 8 | `/login` with new-password step, `/forgot-password`, `/` redirect. Marketing page and `ui/sheet.tsx` (only used there) deleted | `src/app/` |
| 9 | Mock API: 9 routes, 4 users, 3 branches (2 active), 72 cases, 32 units, dev toolbar | `src/lib/api/mock/` |
| 10 | DataTable `serverPaging`, StatusBadge `recordType`, PriorityBadge, ErrorState, RefreshButton `onRefetch`, ExportButton `onDownload`, formatters, `usePaged`, async cases repo. `http/equipment.ts` deleted | `components/shared`, `components/ui`, `src/lib/{format.ts,api/use-paged.ts,repos/http/cases.ts}` |
| 11 | 100 new tests | `src/lib/api/{client,contract}.test.ts`, `src/lib/auth/auth.test.ts`, `scripts/contract-check.ts` |

## Commands

| Command | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm test` | 129 passed (29 old + 100 new), check-design 0 violations |
| `npm run lint` | 40 problems (13 errors, 27 warnings), all old; baseline was 41 (14 + 27). Exit code stays 1, as before |
| `npm run build`, mock `1` | exit 0 |
| `npm run build`, mock `0` | exit 0; 0 files with mock text in `.next/static` and `.next/server` |
| `grep -ri logicon src` / new inline styles | 0 / 0 |

Tests proved by breaking the code on purpose: 18 of 19 changes made a test fail. The other is redundant (a later origin check in `safeNext`
refuses the same input). That run was before the 409 change; the 409 tests were edited after it.

Headless Chrome on the production mock build, all four users: sign-in, wrong password, reload, `next=` (three bad forms refused),
depot picker and wordmark, search, theme / sidebar memory, each injected failure, sign-out across tabs, new-password step, no-module
page, toolbar user switch: all ok. All 59 other pages open for `owner`. On two of them (`/dashboard`, `/storage`) the console shows
404s: old links to pages that do not exist (`/activity`, `/approvals`, `/storage/checkin`, `/storage/checkout`). Not changed here.
Tariff customer-rate pages were opened with a made-up id. Mock `0` build without APIs: "Cannot reach the server", toolbar absent.

## Decisions taken

1. The session gate is in the root layout, not in `AppShell`: pages mount outside AppShell, so their queries would run before sign-in.
   The permission guard is in `AppShell` as asked. `ToastProvider` moved to the root for the same reason.
2. `/new` pages the table does not name (equipment, tariff, vendor) carry the area's manage permission. Data only, not enforced.
3. A new static page under a register fails the route test until it gets its own row. At run time a path in no row is closed.
4. A 403 on sign-in shows the server's title: there it is about the account. Elsewhere it is the fixed text.
5. Refresh answering 5xx or 429 is not a sign-out (it shows "cannot reach the server", with Retry).
6. An answer that arrives after sign-out or a user change is dropped (`code: "aborted"`, never shown).
7. react-query does not retry reads: pages offer Retry.
8. `scripts/check-design.mjs`: the exemption for the deleted marketing page is gone.

## Not done

- **Real API** (SCT-TEST sign-in, reload, depot picker, search, sign-out): not checked, see above. HTTPS cookie flow included.
- Components and `usePaged` have no unit tests (no DOM test library here). DataTable server paging, ApiErrorAlert, PriorityBadge,
  `onRefetch` and `onDownload` have no caller yet: type-checked only, never seen on screen.
- No independent code review.
- The language choice changes no text yet. The top-bar button shows the sign-in page's choice; `/settings/language` does not save to it.

## Backend gaps

No new gap. Checked: `POST /auth/refresh` has a 10 s grace window for two tabs refreshing at once (`RotationGraceSeconds`), so the
client's single retry works. Only the OpenAPI text ("revokes the whole session chain") does not mention it.

Known gaps met again: G-M00-30 (`code`, `reference` not on `ProblemDetails`), G-M00-34 (no 200 on `/auth/password/expired`), G-M00-36 (no
404 on `/units/by-container/{containerNo}`), G-M00-25 (no sort).
