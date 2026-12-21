# UI prompt 31 — backend batch 13: parts and purchasing (2026-12-21)

Backend: worktree `platform`, branch `feat/repair-p0`, local only (not deployed): rebuild and restart the Repair API first.
Everything is additive. **The OpenAPI is the contract**; where this file disagrees, the OpenAPI wins: say so in the result.
Contract, digest: refreshed 2026-12-21 in `docs/UI-integration/openapi`. Root: `/api/repair`.
Builds on prompts 18 (parts / stock) and 19 (purchasing / vendor bills): replace the workarounds they describe.

| Gap | Backend change | What the UI does |
|---|---|---|
| 18-1 / 18-2 | `GET /parts/vocabulary` = `{ materialCategories: [{ code, labelEn, labelLocal }], docTypes: [{ code, labelEn }], adjustmentReasons: [{ code, labelEn }] }`. Categories are the MATERIAL_CATEGORY code list (saving a material refuses others: 400 on `materialCategoryCode`). `SaveStockDocumentRequest.docType` / `.reasonCode` are now enums in the contract | Category select, doc-type tabs and the ADJ reason select from this one call (labelLocal for TH when present). Delete the `// GAP 18-2` constant |
| 18-3 / 19-1 | `supplierName` on material offers (`MaterialDto.suppliers[]`), reorder rows, purchase orders (list + record), goods receipts; `storeCode` on purchase orders (list + record) and receipts; `vendorName` on vendor bills and billable rows | Show the name beside (or instead of) the code; drop the per-code supplier cache and the store-per-id lookups. Null = the party no longer exists: show the code |
| 18-4 | `GET /parts/materials/summary?q=&categoryCode=&active=&storeId=` = `{ materialCount, outOfStockCount, belowReorderCount, stockValue }` over the whole filter (same filters as the list) | The cards above the material list read it, refreshed with the filters; drop "on this page". `belowReorderCount` is null without `storeId` |
| 19-2 | `GET /vendor-bills/exports?branchId=` (paged, newest first) = `{ batchRef, exportedAt, branchId, billCount, totalAmount, currencyCode, billNos }`; right `repair.vendor_bill.export` | "Past exports" tab; each row downloads `GET /vendor-bills/exports/{batchRef}`. `currencyCode` / `branchId` null = mixed |
| 19-3 | Already in the contract: the export file is `text/csv`, or `application/zip` for `format=SAP_B1` | Save the file under the name in `Content-Disposition` |
| 19-4 | A purchase order in PENDING_APPROVAL has `approvalLevel`, `approvalPermission` (the right the policy needs) and `canApprove` (the caller holds it at the depot and, with MAKER_CHECKER_REQUIRED, did not raise the order). Other states: null / false | Show "Waiting for approval (level {approvalLevel}, needs {approvalPermission})"; show Approve / Reject only when `canApprove`. Keep showing a 403 title if it still comes |
| 19-5 | `approvedByName` on purchase orders, stock documents and vendor bills | "Approved {date} by {approvedByName}" |
