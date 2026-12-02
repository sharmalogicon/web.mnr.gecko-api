# UI prompt 07 — backend shared batch 7: discount lines + after-hours at work start (2026-12-02)

Written 2026-12-02 for the UI session (repo `web.mnr.gecko-api`). Run it **after** prompt 06. Backend: platform commit `8b1831b` (everything of 2 Dec merged), local only, not deployed.
Contract: `D:\SHARMA\PROJECT\gecko\agent-work\repair\repair-api.final2.json` (the FINAL Repair contract; it replaces `repair-api.final.json` of prompt 06).
Same rules as prompts 01–06 (only `src/`, `scripts/`, `package.json`, the lock file and `docs/UI-integration/openapi/`; the OpenAPI wins over this prompt; role-based access stays off; do not commit).

## Task

1. **Contract.** Copy `repair-api.final2.json` over `docs/UI-integration/openapi/repair-api.json`, run `npm run api:types`, repair what no longer compiles.
2. **Mock.** Same answers as the real API for every row below (DISCOUNT lines are made by the server, never by the client).
3. Wire the rows. All changes are additive.

| # | Page area | What changed | What the UI does |
|---|---|---|---|
| 1 | Estimate lines | `priceSource` adds `DISCOUNT`: a server-made line, one per discount of the payer's CONTRACT tariff and bill-to group; negative `sundryAmount` / `lineTotal`; the discount id in `containerRepairSurchargeId`. Made only while the estimate is DRAFT | Show like SURCHARGE lines, read-only, amount with a minus (red); never count them as repair lines (line counts, damage totals) |
| 2 | Owner decision (partial) | discount lines are in scope; the server caps a discount so the net of the approved work never goes below 0 | Approve / reject only for a discount line (no amount box); show the capped amount the server returns |
| 3 | Charges / to bill | billable items may be negative; `readyReason` adds `WORK_START`; an after-hours / weekend / holiday surcharge is billed once when a work order first starts inside the depot's after-hours window (source SERVICE = the work order) | Minus amounts; label "After-hours (work start)" with a link to the work order |
| 4 | Release | 409 when the chosen items' discounts exceed their charges | Show the message; suggest releasing the discount with its work |

## Done means

`npx tsc --noEmit`, `npm test`, `npm run lint` (new findings only), `npm run build` with the mock variable `1` and `0`. Write
`docs/UI-integration/prompts/RESULT_07_BACKEND_SHARED7.md`: per row what changed, commands with output, what was not done, new backend gaps.
