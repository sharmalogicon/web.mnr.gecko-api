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
3. NEXT: P4 (plan at the end of this file) — start it in a NEW session (26 Nov session context was full).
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
- [ ] re-scaffold RevenueDbContext + tariff.container_repair_rate / _rate_tier / container_repair_surcharge
- [ ] Platform API endpoints /api/revenue/repair-tariffs: schedules (reuse the schedule create / approve / version flow, module
      REPAIR), rows CRUD by kind (REPAIR rows CEDEX-checked through IMasterDataReferences.RepairCodesAsync; SERVICE rows charge
      codes of module REPAIR; LABOUR rows per trade REPAIR_TRADE), tiers, surcharges; entitlement REPAIR or REVENUE (doc 03 §3.2:
      an M&R-only tenant maintains its repair tariff)
- [ ] Gecko.Revenue.Contracts IContainerRepairRating.PriceAsync(branch, payer party, at, category, size, lines[CEDEX keys + sizes
      + qty | service charge code]) -> per line hours, labour rate, labour, material, service, total, source rate + tier,
      MANUAL when no rate; surcharges per estimate / line; CONTRACT (party) beats PUBLIC; in force at the date
- [ ] AddRevenueContainerRepairRating (Revenue, read-only slice) for the Repair host
- [ ] tests (Revenue.Tests: rows / tiers / surcharges / pricing order; Repair.Tests: the contract from the Repair host), commit

