# UI prompt 30 — backend batch 12: cleaning and PTI (2026-12-21)

Backend: worktree `platform`, branch `feat/repair-p0`, local only (not deployed): rebuild and restart the Repair API first.
Everything is additive. **The OpenAPI is the contract**; where this file disagrees, the OpenAPI wins: say so in the result.
Contract, digest: refreshed 2026-12-21 in `docs/UI-integration/openapi`. Root: `/api/repair`.
Builds on prompts 16 (cleaning) and 17 (PTI): replace the workarounds they describe.

| Gap | Backend change | What the UI does |
|---|---|---|
| 16 gap 2 / 17 gap 7 | `GET /cleaning/jobs/{id}/certificate` and `GET /pti/jobs/{id}/certificate` refuse with 422 `code` = `NO_CERTIFICATE` (cleaning not CERTIFIED, PTI not PASSED) | Translate the code (EN + TH): "No certificate yet". Keep hiding the button until CERTIFIED / PASSED |
| 16 gap 3 | `GET /cleaning/bays?isActive=true\|false` (left out = all) | Bay board and bay pickers ask `isActive=true`; the bay set-up page keeps all, with a "Show retired" toggle on `isActive=false`. Drop the client-side filter |
| 17 gap 1 | `GET /pti/jobs?from=&to=` = depot days the PTI was **completed** (`endedAt`); PTIs not completed are left out | "Completed today" zone = `status=COMPLETED&from=<today>&to=<today>` (depot day). Drop the client-side filter over the latest 50 |
| 17 gap 2 | `GET /pti/jobs?q=` = PTI no. (whole or start), container no. start, or the requester's party code | One search box, as on cleaning. `containerNo=` still works |
| 17 gap 4 | `technicianName` on every PTI job (list rows and record) | Show it; drop the name lookup from the technician list. Null = no technician yet |
| 17 gap 6 | PTI record: `preCool` = `{ setPointC, billed, billableItemId, chargeCode, amount, currencyCode, status }`; `null` when no pre-cool was asked | On a COMPLETED PTI with `preCool`: line "Pre-cool to {setPointC} °C — billed {amount} {currencyCode}" linking to the charge item; `billed=false` = "Pre-cool not billed yet (no PRE_COOL rate)" next to the "Bill" button. `status` is the item's (READY, HELD, RELEASED, CANCELLED) |
| batch 11 note | Saving a checklist refuses a required photo angle that is not a code (letters, digits, `_`, at most 20): 400 on `requiredPhotoAngles` | Show the message beside the required-angles field; pick angles from `/standards/vocabulary` `photoAngles` and upper-case typed ones |

Already done earlier, nothing new here: `GET /intake/visits?equipmentCategory=` (prompt 29) for the reefer picker; the technician list for cleaning-only and PTI-only users (prompt 28).
