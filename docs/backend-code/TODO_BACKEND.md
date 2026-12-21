# Gecko.Repair backend code — TODO (resume here after a crash)

Code lives in `D:\SHARMA\PROJECT\gecko\platform` (the platform solution, `Gecko.Platform.slnx`),
branch **feat/repair-p0** (from `main` 81bcbb9; owner 25 Nov). The branch `fix/freight-api-gaps`
(2 unmerged freight commits) was left untouched. Database sources: `docs/database/` (runs 001–047 local).

Projects (doc 03 §3.1, mirroring Gecko.Fleet*):
- Gecko.Repair            module: Domain / Application / Infrastructure (scaffolded RepairDbContext) / Endpoints, RepairModule.cs
- Gecko.Repair.Contracts  RepairModuleCode "MNR", events, IRepairCaseReader (only thing other modules reference)
- Gecko.Repair.Api        host RepairHost (App Service geckorepair), /api/repair/*, RequireModule("MNR")
- Gecko.Repair.Tests      integration + RLS tenant-isolation tests (TestDatabase)
- (P2) Gecko.Repair.Connectors worker host

## >>> NEXT STEPS (owner 26 Nov) — do in this order; if the session is full, continue in a new session from here
1. [DONE 26 Nov] Pass on the Freight pass-3 results table (agent ran in worktree platform-freight, branch fix/freight-api-gaps; its report /
   web.freight.gecko-api docs/backend-analysis/TODO.md section "UI pass-3 backend fixes").
2. [DONE 26 Nov: P3a 55adfd6, P3b da036f1, P3c 7abeee6; Repair tests 46/46, solution 0/0, Architecture 48/48] Re-scaffold RepairDbContext (command in RepairDbContext.Partial.cs, now incl. mcase / survey / doc tables), build P3
   (dotnet build Gecko.Platform.slnx -m:2 -nodeReuse:false -p:UseSharedCompilation=false), fix the build, run Gecko.Repair.Tests,
   commit P3a (cases), P3b (surveys), P3c (attachments / marks / PDF) SEPARATELY. Never build while another build runs.
3. [DONE 26 Nov] P4 (4607a3f). P5a/b DONE 26 Nov (950c093): owner profiles, estimates, depot approval, send (PDF / EDI
   outbound / auto-approve), owner decisions; Repair 51/51, Revenue 243/243, Architecture 48/48.
   P5c DONE 26 Nov (fcd2a72): EdiInbox (edi_inbound NEW -> APPLIED / EXCEPTION, canonical v1 reply payload {decision, scope,
   approverName, decidedAt, rejectReason, lines[{lineNo, decision, amount}]}), /edi/inbound + apply + resolve, /estimates/{id}/edi/requeue,
   /estimates/expire-due, EstimateJobs hosted in the Repair API (RepairSystem finds tenants, app-lock, Repair:EstimateJobs); Repair 54/54.
   P5 is complete. Supplementary -> work-order extension comes with work orders (P8).
   P6 DONE 26 Nov (831d175): billable items by owner trigger (ON_APPROVAL / ON_COMPLETION / by hand), releases per bill-to to Revenue
   (IContainerRepairChargeIntake -> billing.container_repair_charge, invoices /api/revenue/container-repair/invoices) or exported
   (CHARGES_READY + CSV), hold / cancel (invoiced = credit note in Revenue), job auto-release (AUTO_RELEASE_CHARGES); Repair 57/57.
   P6 OPEN for owner: credit notes for M&R invoices (Revenue CreditNoteEndpoints knows TOS / TRUCKING / FLEET only); survey fees,
   cleaning, PTI as billable sources come with their phases; depot profile request has no chargeExportConnectorId field yet
   (export goes to webhooks; the column exists); invoice PDF / e-Tax for M&R invoices not wired.
   P6 credit notes DONE 28 Nov (platform 866b56a): /api/revenue/credit-notes credits an M&R invoice — source REPAIR (found by
   billing.container_repair_invoice_line), VAT whole baht on the note like the invoice; invoice + container_repair_charge unchanged
   (stays INVOICED). DB: REPAIR_RUN 057 (gecko_revenue 83_credit_note_source_repair, widens ck_credit_note__source) local done;
   AZURE: run 057 with the publish. Not done: credit note PDF / e-Tax (none exists for any product yet); Repair does not show the credit.
   P7 DONE 27 Nov (0822c98): parts & stock (part.* re-scaffolded, 15 tables). /parts/materials (+ pack units, supplier offers, stocking rules per
   store), /parts/stores (+ bins, one default per depot), /parts/stock (+ /ledger), /parts/purchase-orders (DRAFT -> submit -> APPROVED or
   PENDING_APPROVAL by PURCHASE_ORDER policy -> approve / reject (maker-checker) -> send -> PARTIAL / RECEIVED, close, cancel),
   /parts/receipts (against PO lines, or direct up to DIRECT_RECEIPT_LIMIT; post = stock in at WMA, fxRate when the PO is in another
   currency; reverse), /parts/stock-documents (ADJ incl. OPENING at cost, TRF, CNT, RTV; ADJ / CNT reaching a STOCK_ADJUSTMENT policy
   wait for approval), /parts/reorder (+ /purchase-orders: drafts per store / supplier / currency). StockPosting = Fleet's WMA engine.
   New series REPAIR_RTV (P7) and REPAIR_RTN (P8). Repair 60/60, Architecture 48/48.
   P7 OPEN for owner: ISS / RTN and reservations need work orders (P8, DB CHECK needs work_order_id); the receipt's FX rate is kept in its
   remarks only (no column); approval-policy amounts are compared without FX; a count's variance is taken against stock at posting.
   P8 DONE 27 Nov: work orders (work.* re-scaffolded, 9 tables). /technicians (a tenant user, home depot, IN_HOUSE / CONTRACTOR, REPAIR_TRADE
   skills); /work-orders: REPAIR from an APPROVED case (approved estimate lines -> tasks, damage marks copied; /tasks/sync for later
   supplementaries) or REWORK of a COMPLETED one; PLANNED -> release -> IN_PROGRESS (first clock-on / task done; case IN_REPAIR) ->
   hold / resume -> submit (AWAITING_QC) -> qc PASS (a COMPLETED POST_REPAIR survey; checker did not log labour) / FAIL (named tasks back)
   -> complete (condition after; case COMPLETED, ON_COMPLETION billing) -> reopen (reason; report SUPERSEDED). Labour: clock-on / clock-off
   (rounded up to LABOUR_ROUNDING_MINUTES), manual + reversal, cost = labor_cost_rate (branch, else tenant; none = 0). Parts: reservations,
   ISS (fills a reservation) / RTN (at the job's cost, up to the net issued) stock documents. Sublets (WORK_ORDER_SUBLET policy, approve /
   send / done / cancel). Costs rolled up (labour + material + sublet). Write-back by yard source: STANDALONE applied at once (CONFIRMED),
   CONNECTOR outbound REPAIR_COMPLETED (SENT; PENDING if nothing takes it), GECKO_TOS outbox RepairCompleted -> RepairCompletedHandler ->
   ITosRepairOutcome.ReportRepairCompletedAsync (new: condition / grade on the TOS stay + hold release) -> CONFIRMED or FAILED.
   Repair API host drains the REPAIR outbox (Repair:Outbox:Enabled, PollSeconds; RepairSystem). Repair 62/62, Architecture 48/48.
   DB: REPAIR_RUN 056 (gecko_master SURVEY_TYPE POST_REPAIR) local done; AZURE: run 056 with the publish.
   P8 OPEN for owner: no vendor bill matching yet (bill_match_status stays NOT_BILLED); no OT labour rate use (ot_cost_per_hour kept);
   sublets in the depot currency only; a FAILED GECKO_TOS report is put right in TOS (no retry endpoint yet).
   P9 (cleaning, PTI, tank tests) split: P9a cleaning, P9b PTI, P9c test / certificate due list.
   P9a DONE 27 Nov: clean.* + reefer.* scaffolded. /cleaning/bays (capabilities = CLEANING_BAY_CAPABILITY, hazmat, food grade, state;
   OCCUPIED only by a running job). /cleaning/jobs (REPAIR_CLN): for a visit IN_DEPOT (or a case's visit); standard steps per
   CLEANING_TYPE; QUEUED -> assign (bay must fit: type capability, hazmat residue, food grade, reefer) -> start (bay OCCUPIED) <-> pause
   -> complete (all steps done/skipped; bay freed) -> inspect PASS -> certify (cert no. default <jobNo>-C; billed READY item source
   CLEANING at the CLEANING_CHARGE_CODE (default WASHING) SERVICE rate of the REPAIR tariff for requester / owner / line; no rate = not
   billed, POST /bill later; CLEANING_COMPLETED outbound; case milestone) / FAIL -> ASSIGNED re-clean. Steps start/done/skip; chemicals
   STOCK (posted ISS doc for the cleaning job, WMA) or DIRECT (price + reason), reversal (RTN doc back at issue cost). Labour = done steps'
   minutes at the CLEANER labor_cost_rate. Certificate PDF (GET /certificate, en/th). AUTO_OPEN_CLEANING_ON_CL opens a WATER_WASH job
   at gate-in / condition change. New settings CLEANING_CHARGE_CODE, PTI_CHARGE_CODE. Repair 64/64, Architecture 48/48.
   P9a OPEN for owner: certified cleaning does not change the visit condition (CL -> AV) — the yard / user does; no cleaning SLA
   settings (sla_due_at stays null); certificate rendered on request, not stored as an attachment; EFTCO ECD tank layout later.
   P9b DONE 27 Nov: /pti/jobs (REPAIR_PTI) for a REEFER visit IN_DEPOT (or a case's visit; one open PTI per visit): the tenant's ACTIVE
   PRE_TRIP / REEFER checklist (owner's own first) becomes result lines (item code from the label key, PTI category mapped);
   REQUESTED -> schedule (ACTIVE technician with REEFER_TECH) -> start -> hold/resume -> PUT /results (readings, expected range: a
   reading outside cannot PASS; FAIL needs fault code or remarks; own lines by item code + label) -> complete PASS (every line PASS/NA;
   certificate <ptiNo>-C) or FAIL (reason); labour hours at the REEFER_TECH rate + material + other; unit_profile last PTI (+ refrigerant);
   billed READY item source PTI at the PTI_CHARGE_CODE SERVICE rate (PASS or FAIL; POST /bill later); PTI_COMPLETED outbound; case
   milestone. POST /estimate after FAIL: DRAFT REPAIR estimate on the case (opens a PTI case when none). Certificate PDF (PASS only).
   Shared ServiceCharges (cleaning + PTI billing). Repair 66/66, Architecture 48/48.
   P9b OPEN for owner: PTI_CHARGE_CODE default PTI does not exist as a charge code for SCT / KORAKIT — set the setting or add the code;
   pre-cool is not billed separately (SERVICE source); no ATP unit_test written by a PTI; power session is a reference only.
   P9c DONE 27 Nov: GET /units/expiring (?withinDays= 0-365 default 30, branchId= boxes in that depot now, testTypeCode=, overdueOnly=):
   the latest unit_test per unit + type whose next due date is in the window or past (a later test replaces it), days left in the depot's
   time zone, the box's IN_DEPOT visit. Recording tank / CSC / ATP tests stays P1 (/units/{id}/tests). Solution 0 warnings 0 errors,
   Repair 67/67, Architecture 48/48. P9 COMPLETE (no new DB run: 036/037 were run 25 Nov).
   P9c OPEN for owner: no nightly job placing a CSC_EXP / test-due hold on expired boxes (gap analysis "expired boxes must not be released");
   no reminder notifications.
   P9c expiry hold job DONE 28 Nov (platform bb3893a): Application/Units/ExpiredTestHolds + ExpiryHoldJob (Repair:ExpiryHolds, hourly, app-lock
   repair-expiry-holds, ConnectionStrings:RepairSystem). Owner rules: latest test of ALL types overdue (depot day) or FAIL -> CSC_EXP hold via
   VisitIntake.PlaceHoldAsync (source UNIT_TEST, mirrored to the yard); a user releases it (no auto release); released = not put back for what
   it covered, a later due / failed test holds again. Settings EXPIRED_TEST_HOLD (true), EXPIRED_TEST_HOLD_CODE (CSC_EXP),
   EXPIRED_TEST_HOLD_TYPES (ALL). No DB run. Repair 75/75. Still open: reminder notifications before a test falls due.
   P10 split: P10a vendor cost cards, P10b vendor bills, P10c modifications, P10d incidents (vend/mods/incident scaffolded; runs 038/039
   were run 25 Nov).
   P10a+b DONE 27 Nov: /vendor-rate-cards (REPAIR_VRC; tenant-wide cards numbered at the first depot by branch code): DRAFT header + PUT
   /lines (REPAIR rows keyed like the sell tariff or SERVICE rows by charge code; unit cost = hours x rate + material) -> submit -> approve
   (maker-checker; an approved card in force for the same vendor + scope ends the day before; a later one is refused) / reject / cancel;
   GET /lookup (card in force, depot card before tenant card, most specific row first). Sublets: QuotedCost optional, VendorRateLineId +
   Quantity price it (row of an approved card in force, same vendor, depot currency); sublet DTO shows vendorRateLineId / vendorBillId.
   /vendor-bills (REPAIR_VBL; vendor invoice no. once per vendor): lines pay DONE sublets (expected = actual cost), POSTED receipt lines
   (line amount) or OTHER; matched on every save against VENDOR_BILL_MATCH_TOLERANCE_PCT (MATCHED / WITHIN_TOLERANCE / OVER_TOLERANCE /
   NO_SOURCE); due date from the card's credit days; submit: MATCHED -> APPROVED by the system, VARIANCE -> PENDING_APPROVAL -> approve
   (VENDOR_BILL policy permission, maker-checker) / reject; dispute (DRAFT, DISPUTED; re-save re-matches); cancel frees sublets / receipt
   lines (lines soft-deleted); sublets mirror MATCHED / DISPUTED / NOT_BILLED; POST /export (APPROVED -> EXPORTED, batch VBX-...) + GET
   /exports/{batchRef} CSV (one row per line). Repair 68/68, Architecture 48/48.
   P10a/b OPEN for owner: tiers_json not used (flat unit cost); CEDEX codes on cost rows not checked against master; card EXPIRED status
   not set by a job (inForce computed); SAP B1 export later; no sublet margin report yet ("sublet margin per case" -> reporting).
   P10c DONE 27 Nov (a40cba0): /modifications (REPAIR_MOD) on a case, or a MODIFICATION case opened for the visit: PROPOSED -> /estimate
   (DRAFT MODIFICATION estimate, priced / sent / owner-approved as usual) -> class-submit (society) -> class-approve (ref) -> approve (estimate
   APPROVED, class passed) -> start (MODIFICATION work order; work orders now accept kind MODIFICATION, tasks from the MODIFICATION estimate)
   -> complete (work order COMPLETED) -> certify (certificate no., data plate); reject / cancel with reason; case milestones.
   P10d DONE 27 Nov: /incidents (REPAIR_EMG, INCIDENT_TYPE, severity): OPEN -> on-site -> contained -> close (resolution, root cause,
   response cost; chargeable call-out billed READY item source INCIDENT to billToPartyCode at the SERVICE rate of calloutChargeCode or
   CALLOUT_CHARGE_CODE, default EMERGENCY) / cancel (reason); severity, notes, responders joined/left; every step on the append-only
   timeline; /case opens a DAMAGE case for the box in the depot; ?open=true board critical first. ServiceCharges takes an explicit
   payer / charge code and no visit. Solution 0 warnings, Repair 70/70, Architecture 48/48. P10 COMPLETE (no new DB run).
   P10c/d OPEN for owner: no notification to the depot manager on a CRITICAL incident (Notification module hook); EMERGENCY / PTI
   charge codes missing for SCT-TEST (and likely SCT / KORAKIT); modification certificate not printed; incident photos via doc.attachment later.
   P11 (backend core) DONE 27 Nov: config.client_depot scaffolded; /setup/client-depots (repair.client_depot.manage): a branch becomes a client's
   depot (DRAFT; one per branch; country / time zone / currency from the depot profile; intake PORTAL / EMAIL / CONNECTOR(IN|BOTH), report
   PORTAL / NONE / EMAIL / WEBHOOK / CONNECTOR(OUT|BOTH), each with exactly its reference; estimate route; bill-to CLIENT_DEPOT or OWNER
   only when ownerBillingAllowed) -> activate (tenant REPAIR_TENANT_KIND = REPAIR_CONTRACTOR) / suspend / resume / end. At an ACTIVE client
   depot: estimate charges and service charges (cleaning, PTI, incident) bill the client party; outbound events in its report set go to its
   report connector too. New outbound producers: CASE_OPENED (case opened) and ESTIMATE_APPROVED / ESTIMATE_REJECTED (owner decision).
   UnitDueTests fixed (UTC day when no branch). Repair 71/71, Architecture 48/48.
   P11 REST (backend) DONE 28 Nov (no new DB run):
   - Work requests (Application/Contractor/ClientWork.cs): only at an ACTIVE client depot. requestKind SURVEY / ESTIMATE / REPAIR (default)
     -> DAMAGE case, CLEAN -> CLEANING, PTI, MODIFICATION, PERIODIC, ON_HIRE, OFF_HIRE; linked to the box's IN_DEPOT visit, else a case on
     the container (registered if new; ownerPartyCode from the request). A box with an open case: WORK_REQUESTED on its timeline instead.
     The same request ref twice changes nothing (client_ref = hash of client depot + ref). Three doors:
     (1) WORK_REQUESTED on /integration/inbound/{connectorCode} — must be the depot's intake connector (else EXCEPTION INVALID);
         facts requestKind, priority, remarks, sourceRef, ownerPartyCode;
     (2) POST /cases/work-requests (repair.case.manage): staff key a request taken by phone / from the client's portal;
     (3) POST /integration/email-intake (repair.integration.manage): the mail router posts each mail sent to a client depot's intake
         alias (to -> client depot; container from the router or the subject / text; kind word in the subject; Message-ID = ref).
   - E-mail status reports (report channel EMAIL): the reported events become outbox messages ClientDepotReportEmail (same transaction),
     sent by ClientReportEmailHandler on the Repair host's REPAIR dispatcher through IEmailSender (new
     NotificationModule.AddNotificationEmail: tenant SMTP relay, else Notification:Email; "Log" by default).
   - Estimate route: DEPOT (default) = send goes to the client depot (owner EDI channel and auto-approve limit not used; history says so),
     the decision is recorded as the client party's; OWNER_ON_BEHALF = as before. New outbound ESTIMATE_SUBMITTED on send (all depots).
   - Client rate card: client depots billed to CLIENT_DEPOT price estimates with payer = the client party (its CONTRACT); SaveClientDepotRequest
     takes tariffScheduleId + tariffScheduleNo (together) and a tariff other than that card leaves the lines unpriced with the reason.
   - Tests: ClientDepotTests (2), IntegrationTests updated (WORK_REQUESTED no longer IGNORED). Repair 73/73, Architecture 48/48.
   P11 OPEN: guest access for client users (Identity counterparty), embeddable web components, deep links, OIDC/SAML SSO, white-label
   (Identity / UI work — not Repair backend); the mail router itself (a mailbox reader that calls /integration/email-intake); the rate
   card id is not checked against Revenue (no schedule lookup contract); report e-mails are plain text in English; a retried report
   mail may reach an address twice (at-least-once). AZURE: Repair host needs RepairSystem (outbox) and the Notification:Email settings.
   P12 (audit + reports) DONE 28 Nov (no new DB run; 21_audit + 22_rpt were run locally before):
   - Reports: Endpoints/Reports/ReportEndpoints.cs, GET /reports (library, 18) and /reports/{code}?format=json|csv|xlsx|pdf with branchId,
     from/to (period reports default this month, max a year), party, containerNo, status, flagged, days. Plain SQL over the rpt views
     (not scaffolded; tenant_id = @tenant + base-table RLS); branch scope = the repair.report.view grant (tenant-wide = roll-up).
     CASE_BOARD (also the container case history: ?containerNo=), APPROVAL_AGING, DAMAGED_STOCK (flagged = ready-for-repair backlog),
     ESTIMATE_CUT_RATE (+ _BY_OWNER), WO_MARGIN (+ _BY_OWNER), UNRELEASED_CHARGES, CHARGES_BY_CODE, REPEAT_DAMAGE (?days=, default 90),
     WIP, CLEANING_DAILY, PTI_DAILY, CERTIFICATE_EXPIRY, CASE_ACTIVITY_DAILY, CONNECTOR_SLA, STOCK_POSITION, VENDOR_BILL_AGING
     (daily rows are the depot's local day: see the follow-up note).
     GET /dashboard/kpis (?branchId=): rpt.vw_depot_kpi tiles per depot + their sum. 5,000-row cap with a message.
   - Audit: audit.activity hand-mapped (MapAuditActivity); Application/Audit/RepairAudit.cs writes rows in the same save (tenant from the
     record, so jobs work). Recorded: every case timeline event (CASE_* on the case; a milestone from an estimate / survey / WO /
     cleaning / PTI / modification is that record's action with the case as parent), CHARGE_RELEASED, CHARGE_CANCELLED,
     VENDOR_BILL_SUBMITTED / APPROVED / REJECTED / DISPUTED / CANCELLED / EXPORTED, REPORT_EXPORTED (each download).
     /audit/activities (+ /export, /filters) = the platform auditor's search limited to module REPAIR (admin.audit.view); /audit/integrity
     (+ verify, archives) = A7 on gecko_repair: AddAuditIntegrity("REPAIR", RepairSystem) on the Repair host (worker off in Development;
     digests daily to the write-once audit store; archive copies closed months; retention stays OFF, owner 2026-11-16).
   - Tests/Api/ReportTests.cs (1). audit.activity rows of SCT-TEST stay (append-only ledger).
   P12 follow-up DONE 28 Nov: per-record audit trails (Endpoints/Audit/RecordAuditEndpoints.cs, the Trucking A5 pattern: audit.activity
   merged with old -> new values from the temporal history): GET /cases/{id}/audit (with every action naming the case as parent:
   estimates, surveys, WOs, cleaning, PTI, mods, charges), /estimates/{id}/audit, /work-orders/{id}/audit, /vendor-bills/{id}/audit,
   /setup/client-depots/{id}/audit. Newly audited: SETTING_CHANGED (old -> new value), CLIENT_DEPOT_CREATED / CHANGED / ACTIVATED /
   SUSPENDED / RESUMED / ENDED, ESTIMATE_INTERNAL_APPROVED / REJECTED (level, reason), ESTIMATE_APPROVED / PARTIALLY_APPROVED / REJECTED
   (who decided, by which channel). Case-own steps are CASE_* whoever caused them (a status change made by an estimate is
   CASE_STATUS_CHANGED on the estimate, parent the case); milestones keep their names (WORK_REQUESTED, SURVEYED ...).
   Daily views: CAST(datetimeoffset AS DATE) is the date at the stored offset, and Repair stamps times on the depot clock, so the daily
   buckets ARE the depot's local day already (the "UTC day" wording above was wrong); from / to compare those same dates.
   P12 open items DONE 28 Nov: audited STOCK_DOCUMENT_SUBMITTED / REJECTED / POSTED / CANCELLED (parent = the case when for one),
   PURCHASE_ORDER_SUBMITTED / APPROVED / REJECTED / SENT / CANCELLED / CLOSED, GOODS_RECEIPT_POSTED / REVERSED (parent = the order),
   FILE_ADDED / HIDDEN / SHOWN / REMOVED (an action of the record the file belongs to), OWNER_PROFILE_*, APPROVAL_POLICY_*,
   NUMBER_SERIES_*. Trails: GET /parts/stock-documents/{id}/audit, /parts/purchase-orders/{id}/audit (with its receipts),
   /parts/receipts/{id}/audit, /cleaning/jobs/{id}/audit, /pti/jobs/{id}/audit.
   FIX: RepairDbContext.SaveChangesAsync writes new audit.activity rows as plain INSERTs after the rest of the save, in the same
   transaction (the caller's or its own): EF batches 4+ new rows of one table as a MERGE, which the append-only ledger refuses
   (Msg 37359) — an auto-approved estimate send hit it. PLATFORM NOTE (owner): the other modules map audit.activity the same way
   (Gecko.Data MapAuditActivity, "plain INSERTs" assumed) and would fail the same way on a save with 4+ audit rows.
   DONE 28 Nov (platform ec9c1ef): the fix moved to Gecko.Data (AuditStampInterceptor + Audit/AuditLedgerWrites) for EVERY module;
   the RepairDbContext override is gone. 2+ new audit rows -> plain INSERTs in the save's transaction; failed / cancelled save rolls back
   the transaction it opened and re-adds the rows. Repair 74/74 (AuditLedgerTests), Revenue 243, Freight 33, Trucking 108, Architecture 48.
   PRE-EXISTING (same without ec9c1ef): TOS 17 fail (gate/cash tests "drawer already open" cascade after 3 value asserts; audit integrity
   digest files missing in the local file store), MasterData 5 fail (order-type delete still visible / real order-type codes).
   FIXED 28 Nov: TOS 345/345 (stale SCT-TEST OPEN drawer from 25 Nov removed; 3 lost %TEMP% digest files restored from
   audit.ledger_digest.digest_json, sha256 checked); MasterData 267/267 (platform 707525a: 2 tests still expected 404 for a deleted
   order type; since 47c0187 it is 200 isDeleted).
   P12 OPEN: estimate line edits while DRAFT are not separate actions (the estimate trail shows the totals); TOS ContainerRepairSummary
   feed reads vw_case_board later; report column labels English only. AZURE: run 21 + 91 BEFORE publishing (every audited save writes
   audit.activity); the gecko-audit container + AuditIntegrity settings as for the other modules; ConnectionStrings:RepairSystem.
   NEXT: owner picks the next phase (P11 Identity / UI items above are not Repair backend).
   PAGING DONE 30 Nov (8509112, G-M00-24): 24 growing lists answer PagedResult (page, pageSize <= 200, includeTotal), unique order, in SQL; small
   lists stay arrays. Ledger from/to cut in SQL by PostedAt.Date (.DateTime does not translate). Repair 102/102, Architecture 48/48. No DB run.
   OPEN: server-side sort (G-M00-25).
   AZURE NOTE: the Repair API needs ConnectionStrings:RepairSystem for the job (else replies / expiry wait for the endpoints).
   OPEN for owner: PDF_EMAIL send only freezes the PDF (IEmailSender has no attachments; estimator mails it); no FX in gecko_master
   (tariff in another currency = unpriced line); owner_profile owner/user schedule ids not used (pricing picks the party's contract);
   damage-map picture not yet printed on the estimate PDF (line numbers only); a revision rejected / pending inside the depot is
   CANCELLED on revise (DB rule internal_first forbids SUPERSEDED).
   Note: scaffolding needs the project to build — stash unbuilt code that uses new entities first (git stash -u), scaffold, pop.

## P0 Foundation (doc 03 P0) — DONE, committed ac3bcbe (26 Nov)
- [x] study Fleet P0 pattern (host, module, contracts, support, access, setup, number series, tests, architecture tests)
- [x] create the 4 projects + add to Gecko.Platform.slnx (Host + /Modules/Repair/ folders)
- [x] RepairDbContext for the P0 tables (config.*) + connection strings (RepairApp / RepairSystem)
- [x] endpoints: access, depot profile, settings, number series, approval policy, labour cost rate
- [x] tests: RepairFoundationTests (4), TenantIsolationTests (6), SetupWriteTests (10); architecture tests know Gecko.Repair + Gecko.Repair.Api
- [x] solution build 0 warnings / 0 errors; Gecko.Repair.Tests 20/20; Gecko.Architecture.Tests 48/48; no test rows left in gecko_repair
- [x] committed ac3bcbe on feat/repair-p0 (owner: go ahead, 26 Nov)

Notes:
- test fixture: D:\SHARMA\PROJECT\gecko\database\_migration/test_fixture\F06_repair_trials_for_tests.sql gave SCT-TEST an MNR trial (SSS already ACTIVE); REPAIR_RUN 002 re-run -> SCT-TEST roles got repair.* (TENANT_OWNER 56)
- host port 7500/5500; connection strings RepairApp / RepairSystem in user-secrets id gecko-platform-api
- Gecko.Repair.Api builds clean (0 warnings)

## P1 Code library, detailed models (doc 03 P1) — DONE, committed c456334 (26 Nov)
- [x] re-scaffold: + unit.unit_profile/unit_test, code.* (9)
- [x] MasterData: IMasterDataReferences.RepairCodesAsync (locations with face, components, repair codes) + cached
- [x] RepairStandardsCatalogue: 10 procedural models (DV20 DV40 HC40 RF20 RH40 TK20 FR20 FR40 OT20 OT40, ISO dims, faces 2D+3D, zones -> tenant CEDEX location), ISO map, location-component + component-repair pairs, 2 checklists (BOX_CONDITION, REEFER_PTI). IICL limits NOT seeded (must come from the IICL guide / lessors)
- [x] endpoints: /standards (initialize, vocabulary, iicl-thresholds, location-components, component-repairs), /standards/checklists (versioned DRAFT->ACTIVE->RETIRED), /standards/container-models (+ for-iso, copy, zones, activate) + /standards/model-iso, /units (+ tests, ATP projection)
- [x] build clean
- [x] StandardsTests 6 (Repair tests 26/26); solution 0 warn/0 err; Architecture 48/48; MasterData 262/267 (5 order-type delete tests fail on main too, pre-existing)
- [x] committed c456334; progress reported

Build notes (26 Nov): another session runs tests from the platform-freight worktree on this machine. A wedged shared
compiler server (VBCSCompiler) hung builds; a full build without it ran out of memory. Use:
  dotnet build Gecko.Platform.slnx -m:2 -nodeReuse:false

## P2 Intake & integration core (doc 03 P2) — IN PROGRESS 26 Nov
Split (owner informed 26 Nov): P2a = intake core + standalone register + integration admin + generic REST inbound + exception queue
+ outbound queue admin; P2b = Gecko.Repair.Connectors worker host (webhook dispatch HMAC + retries, SFTP/CSV) + GECKO_TOS adapter
(needs new TOS contracts ITosSurveys / ITosRepairOutcome + ContainerSurveyed/ConditionChanged events).
- [x] re-scaffold: + intake.equipment_visit/visit_event/depot_hold, integ.* (8) = 28 entities (uncommitted)
- [x] Application/Intake/VisitIntake.cs: GateIn / GateOut / Condition / Grade / Location / PlaceHold / ReleaseHold. Adds entities, caller saves.
      GateIn: EnsureRegisteredAsync(UnregisteredBox) + ContainersAsync; one IN_DEPOT visit per container (uq); condition
      (ContainerConditionsAsync), grade (ContainerGradesAsync), parties (PartiesAsync); category from ISO 3rd char
      (G DRY, R REEFER, T TANK, P FLAT, U OPEN_TOP, B BULK, V VENTILATED, else OTHER); STANDALONE -> gate_in_no = REPAIR_GIN.
      Every fact = visit_event (source, source_event_ref = external id, uq (tenant,source,ref,type)), last_event_at.
      GateOut: STANDALONE refused while an ACTIVE hold exists (409); connector facts always applied.
      Holds: HoldsAsync code check; origin REPAIR (users) / YARD (connector); mirror NOT_NEEDED (STANDALONE),
      REQUESTED + outbound HOLD_PLACE/RELEASE_REQUESTED to depot_profile.yard_connector_id (CONNECTOR), REQUESTED only (GECKO_TOS, P2b).
- [x] Application/Integration: IntegrationCatalogue (connector kinds per 06 header; code-map domains CONDITION GRADE HOLD
      ISO_TYPE PARTY DAMAGE REPAIR LOCATION COMPONENT CHARGE; in/out event catalogues per 06 header), CodeMapper (connector map
      first, then tenant-wide; IN/BOTH; unmapped passes through and is validated at apply), InboundProcessor (store RECEIVED with
      raw JSON; idempotent per (connector, external id) -> return existing; map -> MAPPED canonical_json; apply by type ->
      APPLIED + applied aggregate, or EXCEPTION code UNKNOWN_CONTAINER / UNMAPPED_CODE / VISIT_NOT_FOUND / NO_BRANCH /
      ALREADY_IN_DEPOT / INVALID; unsupported types (EQUIPMENT_SURVEYED, WORK_REQUESTED ...) IGNORED with text;
      connector_health upsert; delivery_log IN row; local times without offset read in connector.source_time_zone),
      OutboundQueue.Enqueue (one outbound_event per ACTIVE webhook subscription whose event_types match + optional connector).
      inbound/outbound raw/payload columns are DENY UPDATE: only touch status / attempt / result columns.
- [x] Endpoints/Intake: GET /intake/visits (?status, containerNo, branchId), GET /visits/{id} (+events, holds), STANDALONE register
      (depot_profile.yard_source = STANDALONE only): POST /intake/gate-in, POST /visits/{id}/gate-out, PUT /visits/{id}/condition,
      /grade, /location, POST /visits/{id}/holds, POST /holds/{id}/release. Perms repair.intake.view / repair.intake.gate.
- [x] Endpoints/Integration: connectors CRUD + activate/pause/disable + health; code maps CRUD; webhook subscriptions CRUD
      (https, secret_ref only, events from out catalogue); api clients CRUD (identity_client_id, scopes, branches, rate);
      POST /integration/inbound/{connectorCode} (connector ACTIVE, direction IN/BOTH, kind GENERIC_REST/WEBHOOK_IN; perm
      repair.integration.manage for now — API-client auth comes with the plug-in kit P11); GET inbound (?status=EXCEPTION),
      POST inbound/{id}/retry, /ignore (repair.integration.resolve); GET outbound, POST outbound/{id}/retry, /cancel.
- [x] DepotProfileEndpoints: accept CONNECTOR with yardConnectorId (connector exists, direction IN/BOTH).
- [x] code written + Gecko.Repair.Api builds 0/0 (26 Nov, after the crash restart)
- [x] tests (IntakeTests 3, IntegrationTests 3 -> Repair tests 32/32; no rows left; IntakeTests, IntegrationTests; wipe SCT-TEST intake/integ rows except inbound/outbound which have no soft delete -> admin DELETE)
- [x] build -m:2 (solution 0/0), Architecture 48/48, committed P2a (see git log), progress reported

Notes P2a: holds are Repair actions (visit_event source REPAIR) at every depot; the gate register (gate-in/out, condition,
grade, location) only at STANDALONE depots. Inbound POST /integration/inbound/{code} body = { eventType, externalEventId,
occurredAt, containerNo, branchId, data{...} }. Yard HOLD_PLACED/RELEASED for a REQUESTED Repair hold -> mirror CONFIRMED.
OPEN: gecko_repair container_no CHECK is strict ISO (4 letters + 7 digits) while TOS accepts any 4-11 format (memory
"container number any format") -> non-ISO boxes cannot enter Repair intake; ask the owner.

## P2b Connectors worker + GECKO_TOS adapter — IN PROGRESS 26 Nov (owner: "start P2b")
Before P2b: container numbers relaxed to TOS rule (owner 26 Nov) — gecko_repair run 048 local, platform d82e4d1, docs 39868fa.

P2b-1 outbound dispatcher + Connectors host
- [x] Gecko.Repair/Application/Integration/Connectors/: IConnectorTransport (SDK), OutboundMessage/Target records, ISecretResolver
      (config "RepairSecrets:{name}"; Azure = App Service Key Vault references, no new package), RetrySchedule (10s 30s 1m 5m
      15m 30m 1h 2h 4h, cap 6h), WebhookSigner (Gecko-Signature: t={unix},v1={hex HMAC-SHA256(secret, t + "." + body)}).
- [x] Transports: WebhookTransport (WEBHOOK targets), RestTransport (GENERIC_REST / ERP_REST connectors; auth NONE / API_KEY
      (settings apiKeyHeader, default X-Api-Key) / BASIC (secret user:password) / HMAC (as webhook) / OAUTH2_CLIENT (settings
      tokenUrl, clientId; secret = client secret)); MTLS + vendor kinds -> FAILED "no transport" (P2b-3 / vendor SDK).
- [x] OutboundDispatcher (BackgroundService, RepairSystem login, IsSystemContext): claim READY due or SENDING lease-expired
      rows with READPAST/UPDLOCK (skip PAUSED targets), send, SENT | retry (FAILURE/TIMEOUT, 408/429/5xx) | FAILED at once
      (other 4xx, DISABLED/missing target, no secret, no transport) | FAILED after max_attempts; delivery_log OUT row per
      attempt; connector_health (HEALTHY / DEGRADED / DOWN at 5 failures). Options "Repair:Dispatch" (Enabled, PollSeconds,
      BatchSize, LeaseSeconds). Registered by AddRepairConnectors(), never by the API host.
- [x] Gecko.Repair.Connectors host (Web SDK: GET /health only), slnx, architecture tests
- [x] tests: signature, retry schedule, dispatcher against a stub HttpMessageHandler (sent / 500 retry / 400 fail / paused skip)
- [x] build 0/0, Repair tests 37/37, Architecture 48/48, committed a16d2fa (26 Nov)
      NOTE: the claim UPDATE must not go through a CTE over o.* (DENY UPDATE on payload columns -> refused); it joins a TOP list.

P2b-2 GECKO_TOS adapter — IN PROGRESS 26 Nov
Done first: module code MNR -> REPAIR (owner 26 Nov): REPAIR_RUN 049-054 local, platform fd91ba3, docs 9283881. Azure: run 049-054 WITH the publish.
P2b-2a TOS -> Repair (events in)
- [x] Gecko.Tos.Contracts TosMessageTypes (ContainerGatedIn/Out, GateTransactionVoided, HoldPlaced/Released, ContainerSurveyed);
      TOS SurveyEndpoints queues ContainerSurveyed (surveyId, containerVisitId, gate txn, box, branch, condition, grade,
      serviceable, type, at, damage codes) in the survey's transaction
- [x] Repair TosEventHandler (IOutboxHandler, runs in Gecko.Api where the TOS outbox is drained): only branches with an
      ACTIVE GECKO_TOS depot profile + the tenant's GECKO_TOS connector; turns the TOS message into a canonical inbound
      event (externalEventId TOS-{messageId}) and hands it to InboundProcessor -> Repair problems land in Repair's
      exception queue, never block the TOS outbox (Revenue / Notification share it)
- [x] InboundProcessor: GECKO_TOS facts = source GECKO_TOS (no connector id); data.sourceRef = TOS gate transaction id
      (visit_event.source_event_ref) ; EQUIPMENT_SURVEYED applies condition / grade (cases come in P3);
      EQUIPMENT_GATE_VOIDED (new inbound type): void of gate-in -> visit CANCELLED, of gate-out -> visit reopened
- [x] depot profile GECKO_TOS ensures the tenant's GECKO_TOS connector (ACTIVE, in-process)
- [x] AddRepairTosSubscriptions in Gecko.Api — a no-op when ConnectionStrings:RepairApp is missing (Azure has no gecko_repair yet)
- [x] Repair tests 39/39, TOS survey/gate/outbox 17/17, Architecture 48/48 — committed 81f2695 (26 Nov)
P2b-2b Repair -> TOS (ITosRepairOutcome: place / release hold with ReleaseSource REPAIR, set condition / grade;
      AddTosRepairOutcome in the Repair host; REQUESTED mirrors at GECKO_TOS depots applied in-process)
- [x] gecko_tos run 055 (hold source REPAIR); Repair tests 40/40, Architecture 48/48 — committed (see git log, 26 Nov)

P2b-3 EDI hand-off + PortHub watch — CHANGED by owner 26 Nov
Owner: "create a configuration section only, and throw all the EDI related information to a database; we have another
module for EDI which picks up the pending jobs from various modules and ships them to the parties via sftp, email or other
means". So Repair builds NO SFTP / CSV / EDIFACT transport and adds NO SSH.NET package.
Checked 26 Nov: the database already does exactly this (decision Q22, 10_gecko_repair/14_exch.sql): exch.edi_outbound
(Repair writes a canonical snapshot READY; the EDI service moves it PICKED -> SENT -> ACKED / FAILED) and exch.edi_inbound
(EDI service writes owner replies; Repair applies NEW -> APPLIED / EXCEPTION); role gecko_edi (no member until the EDI
phase); configuration = config.owner_profile.approval_channel = EDI. The GECKO EDI service (EDI/gecko-edi-service, Go)
has no tables yet, so there is no other intake contract to match. => the EDI hand-off is BUILT IN P5 with estimates
(it carries estimate revisions). Nothing for P2b.
- [x] EDI decision recorded; no transport for SFTP_CSV / EDIFACT_VIA_EDI (dispatcher answers "no transport" = FAILED)
- [ ] PortHub watch source — DEFERRED 26 Nov (doc 05 puts it "Phase 1 (after P2)"). Open questions for the owner: PortHub
      deliveries are drained in Gecko.Trucking.Api (live on Azure) and Trucking's PortEventDeliveredHandler takes every
      delivery — a Repair watch needs that handler to skip watch ids it does not own; and what a terminal fact means for a
      depot (a terminal GATE_IN is not the depot's gate-in; EMPTY_RETURN_DEPOT = pre-advice?).

## P3 Cases, surveys & damage marking (doc 03 P3) — PLANNED 26 Nov (code waits for the Freight pass-3 build: one build at a time)
Tables: mcase.repair_case / case_event (08), survey.survey / survey_item / survey_damage (09), doc.attachment / damage_mark (10).
P3a cases
- [x] re-scaffold + mcase.*, survey.*, doc.* (7 tables)
- [x] BUILT + COMMITTED (see NEXT STEPS) (26 Nov, waiting for the Freight agent's build): Application/Cases/RepairCases.cs, Endpoints/Cases/
      CaseEndpoints.cs, VisitIntake damage hook (gate-in + condition), RepairModule (RepairCases, MapCaseEndpoints),
      Tests/Api/CaseTests.cs (3), WipeIntakeAsync += mcase + LKR01 settings. Code assumes scaffold names RepairCase / CaseEvent
      (DbSets RepairCases / CaseEvents) — fix any naming the scaffold differs on.
- [ ] Application/Cases/RepairCases: Open (USER / GATE_SURVEY / CONDITION_RULE / API; one OPEN case per visit; case_no REPAIR_CASE;
      container + iso + category + owner / user parties from the visit or the registry; unit profile link; SLA estimate due =
      opened + SLA_ESTIMATE_HOURS_<priority>), status machine OPEN -> ESTIMATING -> AWAITING_APPROVAL -> APPROVED -> IN_REPAIR ->
      COMPLETED -> CLOSED; DECLINED / AS_IS / SCRAP / CANCELLED terminal (closed_at, reason); REOPENED; priority change
      recomputes SLA; every change = case_event (catalogue in 08 header)
- [ ] auto-open: AUTO_OPEN_CASE_ON_GATE_DAMAGE (default true) — a gate-in / survey / condition fact with a damaged condition
      (ContainerConditionRef.IsDamaged) opens a DAMAGE case GATE_SURVEY with source_survey_ref + inbound_event_id
      (VisitIntake hook, idempotent per visit)
- [ ] endpoints /cases: list (?status, containerNo, branchId, kind, overdue), get (+timeline, surveys, holds), POST open,
      PUT priority / remarks, POST {id}/cancel | close | decline | as-is | scrap | reopen; perms repair.case.view / manage
P3b surveys
- [x] BUILT + COMMITTED (see NEXT STEPS) (26 Nov): Application/Surveys/RepairSurveys.cs (create DRAFT from the ACTIVE checklist, answers + IICL
      verdict LESSOR > TENANT > IICL6, damage lines CEDEX-checked or description, cm from INCH depots, complete -> visit condition /
      grade + case SURVEYED (+ auto damage case), cancel, supersede, CopyYardSurveyAsync YARD_SYSTEM), Endpoints/Surveys/
      SurveyEndpoints.cs (/surveys ...), InboundProcessor EQUIPMENT_SURVEYED copies the yard survey (InboundFacts SurveyType,
      IsServiceable, Damages + InboundDamage; code maps LOCATION / COMPONENT / DAMAGE / REPAIR), TOS ContainerSurveyed payload +=
      damages[] (lineNo, codes, cm, qty, pre-existing, remarks), TosEventHandler maps them, Tests/Api/SurveyTests.cs (2),
      WipeIntakeAsync += survey.* + TEST- IICL limits. Scaffold names assumed: Survey / SurveyItem / SurveyDamage.
- [ ] copy the yard system's gate survey in (source YARD_SYSTEM, source_survey_ref, damage lines with source_damage_ref):
      extend TOS ContainerSurveyed payload with damage lines (location, component, damage, repair, size, qty, pre-existing)
- [ ] Repair surveys: create DRAFT (checklist template ACTIVE version for the category; SURVEY_TYPE code list), answers
      (result, measurement -> IICL verdict from code.iicl_threshold, server-computed), damage lines (CEDEX validated with
      RepairCodesAsync, or a description; cm stored, INCH shown per depot), complete (outcome, condition, grade, serviceable;
      sets visit condition / grade via VisitIntake source REPAIR; case SURVEYED; damaged -> case if none), supersede
      (new DRAFT copying the old, old -> SUPERSEDED on completion), cancel; REPAIR_SUR numbers; perms repair.survey.*
P3c attachments, damage marks, survey PDF
- [x] BUILT + COMMITTED (see NEXT STEPS) (26 Nov): Application/Documents/RepairAttachments.cs (IFileStore folder "repair", hash before store,
      duplicate per record refused, content types per kind, 25 MB / video 200 MB, hide with reason, remove only while the survey
      is DRAFT), DamageMarks.cs (POINT / RECT / POLYGON on the model version for the ISO, derived CEDEX location from
      code.face_zone, label = line / question no, AUTO marks for yard-copied lines, copy-forward on supersede), SurveyPdf.cs
      (QuestPDF via GeckoPdf, en / th labels, cm or inch, photos not hidden), Endpoints/Documents/DocumentEndpoints.cs
      (/attachments, /damage-marks, /surveys/{id}/pdf; perms repair.survey.*), RepairSurveys uses DamageMarks,
      Tests/Api/DocumentTests.cs (1; runs POST /standards/initialize on SCT-TEST), wipe += doc.*.
- [ ] doc.attachment upload (AddGeckoFileStore, sha256 duplicate refusal, hide with reason), signed read links
- [ ] doc.damage_mark (face, x, y, w, h | polygon on the model version; location from code.face_zone), copy-forward
- [ ] survey PDF (QuestPDF) in the depot's document language
- [ ] tests, commit each of P3a / P3b / P3c

## P4 Repair tariff in Revenue (doc 03 P4) — PLANNED 26 Nov; code AFTER P3 builds (owner asked to continue; held back on
## purpose: P3 is ~1,500 lines not yet compiled and Revenue is live on Azure)
DB already built (local): gecko_revenue 80_repair_tariff (tariff.container_repair_rate REPAIR / SERVICE / LABOUR rows +
container_repair_rate_tier bands), 82_repair_surcharge (PERCENT / FLAT, triggers, floor / cap), 81_repair_charge (P5/P6 billing).
Schedules: the EXISTING tariff.schedule header with module_code = 'REPAIR' (was 'MNR' in the design; renamed 26 Nov, no rows existed);
PUBLIC = depot standard, CONTRACT = a liner's / lessor's agreed tariff (customer party); currency, tax, validity, versions,
approval come from the header flow Revenue already has.
- [x] 26 Nov (same session, owner said continue): hand-mapped (Revenue convention, not re-scaffold) RevenueDbContext.ContainerRepair.cs
- [x] Gecko.Revenue.Contracts IContainerRepairRating + Application/ContainerRepairRating.cs (CONTRACT > PUBLIC via VwScheduleEffectives,
      most specific REPAIR row, bands, LABOUR default rate, surcharges by trigger); registered in AddRevenueModule +
      AddRevenueContainerRepairRating (Repair host, no-op without RevenueApp)
- [x] Endpoints/Tariffs/ContainerRepairTariffEndpoints.cs: /api/revenue/container-repair-tariffs/{scheduleId}/rates|surcharges (GET, PUT
      replace on DRAFT) + POST /price-check. Revenue builds 0/0. NOT YET: tests, commit. (Name "container repair": /repair-rate-cards
      is FLEET's workshop card.) FOLLOW-UP: Revenue routes need revenue.tariff.* — REPAIR-only tenants' roles lack them (owner).
- [x] Schedules reuse the ordinary /api/revenue/tariffs flow with moduleCode REPAIR (26 Nov, next session): submit guard needs >= 1
      container repair rate (ScheduleApprovalGuard), RateCount counts them, Revise copies rates / bands / surcharges and Delete of a
      draft removes them (Endpoints/Tariffs/ContainerRepairTariffWriter.cs). Rate PUT now 400s what the DB CHECKs (LABOUR needs a time
      band, no CEDEX on SERVICE / LABOUR, no trade / band / service price on REPAIR, one row per axes combination).
- [x] IContainerRepairRating + AddRevenueContainerRepairRating (see above)
- [x] tests: Revenue.Tests ContainerRepairTariffApiTests (3: validation / replace / frozen; contract > public, bands, labour default,
      surcharges with cap and per line; revise copy + draft delete), cleanup + leak guard cover the 3 tables; Repair.Tests
      ContainerRepairRatingTests (1: priced from the Repair host). Solution 0/0, Architecture 48/48, Repair 47/47.
- [ ] OPEN (owner): entitlement REPAIR-only tenants (routes need revenue.tariff.*); SERVICE charge codes are not limited to module
      REPAIR; LABOUR per trade not checked against REPAIR_TRADE; rows editable only in DRAFT (TOS tariffs also allow an approved
      tariff effective today or later to be edited in place, owner 2026-11-01 — same rule for REPAIR?)


- [x] 2026-12-20 batch 9 `3d63ba6` (P1 gaps) + batch 10 `e3267a6` (P2 cases / estimates / work orders): UI prompt 28. Full suite 215 of 216, then the one failure (enum guard list) fixed and re-run green. One stack overflow in a first full run was never reproduced: run the suite with --blame.
- [ ] NEXT: P2 survey / equipment (14-15), then cleaning / PTI, parts, billing, tariff, modification, settings (BACKEND_GAPS_FROM_AREA_PROMPTS.md). Open: labour overtime flag (column).

- [x] 2026-12-20 batch 11 `fc67eb9` (P2 surveys / equipment): UI prompt 29. Full suite 223 / 223, Architecture 48, MasterData 272. `ContainerRef` (shared master contract) gained an optional `NextExaminationDate`. Next: cleaning / PTI (16–17).
- [x] 2026-12-21 batch 12 `5e6df90` (P2 cleaning / PTI): UI prompt 30. Full suite 223 / 223 (2 AllOrNothing tests hit out-of-memory in the full run, passed 11 / 11 alone), Architecture 48. Also: checklist required photo angles checked. Next: parts / purchasing (18–19).
- [x] 2026-12-21 batch 13 `3da1dba` (P2 parts / purchasing): UI prompt 31. Full suite 224 / 224. Names filled by one endpoint filter (Endpoints/Parts/PartsNames.cs). Next: billing (20).
- [x] 2026-12-21 batch 14 `8093f3d` (P2 billing, Repair + Revenue): UI prompt 32. Repair 224 (1 report xlsx 500 in the full run, 2/2 alone), Revenue 301 / 301. platform-api.json not replaced (docs copy is from a newer branch). Next: tariff (21–23).
- [ ] Owner 2026-12-21: (1) SHOW open / overdue / openAmount on Repair billing (UI prompt: un-hide); (2) SHOW "Recent activity" to cleaning-only / parts-only users (widen the route rights); (3) incident alert by e-mail only OK for go-live; (4) Freight DG lookup: ignore for now; (5) CSC rule confirmed. Do 1 + 2 in the next batch.
- [x] 2026-12-21 batch 15 (owner answers 1 + 2, tariff 21–23; Repair + Revenue + Hosting): UI prompt 33. Recent activity = any Repair view right; labour cost rates readable with vendor_rate.view per depot; vendor cards copy / delete DRAFT / EXPIRED on read / 201; owner profiles audit route, filters, 201; Revenue tariff list branchId / lifecycle / partyCodes, maker-submitter-approver names (endpoint filter TariffNames), X-Row-Version header on row saves (ResponseHeaderMetadata + Hosting operation transformer), copy numbered RT-, library delete rowVersion, enums published. NOTE: run Repair and Revenue suites one after the other (in parallel they disturb each other's tariff data). Next: modification / emergency (24–25).
- [x] 2026-12-21 batch 16a (P2 modifications 24-1 … 24-5, + 25-6): UI prompt 34. GET /modifications/summary (total / open / byStatus), createdAt sort, workOrderStatus on ModificationDto, 400 / 409 NO_SERIES declared on create / update / steps, AttachmentDto.ownerType enum (= RepairAttachments.OwnerTypes, test-checked). Open: upload form / query ownerType not in the document (schema transformer reads DTO properties only).
- [x] 2026-12-21 batch 16b (P2 emergency 25-1 … 25-5): UI prompt 34. Incident summary + closedFrom/closedTo, POST /incidents/{id}/lead (tenant user, timeline NOTE, 422 when closed), alertQueued / alertRecipientCount on create + severity, currentResponders on IncidentDto, 400 / 409 declared.
- [x] 2026-12-21 batch 17 (P2 settings / dashboard 26-2 … 26-5, 27-2 … 27-5; Repair + Identity + Notification + Gecko.Data): UI prompt 35. User update `updatedAt` 409 concurrency_conflict; includeBranchCode documented = countPerBranch; provider catalogue typed (+ ProviderField.kind enum); setting catalogue allowEmpty / isTimeOfDay / isRoleList; APPROVAL_AGING estimateId (column type `id`, not in files); CASE_ACTIVITY_DAILY event options (RepairCases.EventTypes); report date defaults as ISO + defaultHint, GET /reports ?branchId=; RecentActivityDto.containerNo. Next: overtime flag (G-M13-02).
- [x] 2026-12-21 batch 18 (G-M13-02 overtime flag): UI prompt 36. `work.wo_labour.ot_hours` (REPAIR_RUN 077, local; backfilled from the blended rate), reversal mirrors it, `WoLabourDto.overtimeHours` / `isOvertime`. Azure: run 077 with the Repair release. Next: re-export platform-api.json; upload `ownerType` enum; Azure.
