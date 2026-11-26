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
means". So Repair builds NO SFTP / CSV transport and adds NO SSH.NET package.
- [ ] read the EDI module (D:/SHARMA/PROJECT/gecko/EDI/app.gecko-api): its pending-job intake (table / contract, job
      fields, status values, which module writes what) [path fixed]
- [ ] (old line, ignore:) pp.gecko-api): its pending-job intake (table / contract, job
      fields, status values, which module writes what)
- [ ] Repair: config section (per tenant / depot / owner: which events become EDI jobs, message format, partner) + write
      pending EDI jobs in the EDI module's shape; SFTP_CSV / EDIFACT_VIA_EDI connector kinds = "hand to the EDI module"
- [ ] PortHub watch source
