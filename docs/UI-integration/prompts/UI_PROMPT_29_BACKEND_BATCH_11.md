# UI prompt 29 — backend batch 11: surveys and equipment (2026-12-20)

Backend: worktree `platform`, branch `feat/repair-p0`, local only (not deployed): rebuild and restart the Repair API first.
Everything is additive. **The OpenAPI is the contract**; where this file disagrees, the OpenAPI wins: say so in the result.
Contract, digest: refreshed 2026-12-20 in `docs/UI-integration/openapi`. Root: `/api/repair`.

| Gap | Backend change | What the UI does |
|---|---|---|
| G-M03-47 | `categoryLabel` (English) on checklist items and on survey items | Group title = your translation of `categoryCode`, else `categoryLabel`. A tenant may have its own codes, so always keep that fallback |
| G-M03-48 | `GET /surveys?ownerPartyCode=` = the owner the row shows (the case's, else the visit's) | Owner filter on the survey register |
| G-M03-49 | `GET /standards/vocabulary` has `photoAngles: [{ code, labelEn }]`: 12 standard angles, then the tenant's own from its ACTIVE checklists | Fill the angle picker from it (required angles of the checklist first); keep "Other" = no angle. Not a closed list: show an unknown code as it is |
| G-M05-15 | Visit row and visit page: `openRepairCaseId`, `openCaseNo`, `openCaseStatus`, `openCleaningJobId`, `openCleaningJobNo`, `openCleaningStatus`, `repairStatus` (`NONE` without an open case) | Case and cleaning columns; link the numbers. All null = nothing open |
| G-M05-15 | `GET /intake/visits?hasOpenCase=true\|false` and `?inCleaning=true\|false`, by the same rule as the summary's `withOpenCase` / `inCleaning` | Make the two tiles clickable; add `status=IN_DEPOT`, because the tiles count only boxes in the depot |
| 16–17 | `GET /intake/visits?equipmentCategory=` | Category filter (REEFER for the PTI picker) |
| G-M05-16 | Gate-in, gate-out, condition, grade and location at a depot with its own yard system: 409 `code` = `NOT_STANDALONE` | Translate the code (EN + TH). Keep hiding the actions there |
| G-M04-42 | `/attachments` with `ownerType=UNIT_TEST` opens with `repair.unit.view / manage`, `EQUIPMENT_VISIT` with `repair.intake.view / gate`. The survey rights still work for both | Show the certificate column when `can('repair.unit.view') \|\| can('repair.survey.view')`; upload on the matching manage right. Same for visit files with intake view / gate |
| G-M04-43 | `GET /units/expiring?unitProfileId=` and `?containerNo=` (start of the number) | Due badge on the unit page from the server. The list holds due and overdue tests only (`withinDays` up to 365): no row = nothing due. A FAILED test without a due date is not in it, so keep that red badge from `/units/{id}/tests` |
| G-M04-44 | Unit `nextCscExaminationDate` and `nextCscExaminationSource` (`UNIT_TEST`, `REGISTRY`, null), on the list and the record | Show this one date, with the source as a small note. Date null and source `UNIT_TEST` = the last CSC test **failed**: show red "Failed, needs a new examination". Source null = "not recorded" |

Rule for the CSC date: the latest CSC_PERIODIC test on the unit decides; the registry date counts only when there is no such test, or it passed without a next due date.
