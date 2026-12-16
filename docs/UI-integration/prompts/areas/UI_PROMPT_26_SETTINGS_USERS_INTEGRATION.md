# UI prompt 26 — Settings, users and roles per depot, integration / EDI admin

Written 2026-12-16 for the UI session (repo `web.mnr.gecko-api`). Goal: every Settings page reads and saves through the API; the in-memory
`userRepo` / `integrationRepo` go.
Order: area 15 of 16 (after 25 emergency, before 27 dashboard / reports / audit). See `UI_PROMPT_11_AREA_WIRING_INDEX.md`.
**Depends on:** prompt 01 foundation (done), prompt 11 (area wiring index: prompts 02–10 done, contract refreshed, shared rules) (and prompts 02–10 through it).

Contract: `docs/UI-integration/openapi/repair-api.json` + `platform-api.json` (digests beside them). Gap rows: `gaps/12-settings.md`.
Owner decisions: `PHASE_C_DECISIONS.md` #13, #14, #29, #39 and A7; prompt 09 rows 3, 11, 14, 20; prompt 10 (D8). Same rules as prompt 11 §2.
If this prompt and the OpenAPI disagree, the OpenAPI wins: say so in the RESULT file.

## 1. Scope

### Pages to change

| Existing path | What changes |
|---|---|
| `src/app/settings/layout.tsx` | Left nav regrouped (§2). Items filtered by the route table, as today (`routeAllowed`) |
| `src/app/settings/profile/page.tsx` | Own profile from `GET /auth/me/profile`, saved by `PUT /auth/me/profile`; password change; company card read-only (#39). Photo card dropped |
| `src/app/settings/language/page.tsx` | Language saved by `PUT /auth/me/preferences`; date / time / number format stay browser-only; currency select dropped; time zone shown read-only (the depot's) |
| `src/app/settings/display/page.tsx` | No API. Theme / density / sidebar stay in localStorage; "Save" only stores locally |
| `src/app/settings/company/page.tsx` | Read-only company from `GET /api/master/company?branchId=` (#39). Logo card and every input dropped |
| `src/app/settings/users/page.tsx` | Users from `GET /api/users` (paged), user drawer, invitations tab, REPAIR_* role assignment tenant-wide or per depot (#14, D8) |
| `src/app/settings/integrations/page.tsx` | Tabs: Connectors · Code maps · Webhooks · API clients · Inbound · Outbound · EDI replies · Messaging (§4) |
| `src/app/settings/page.tsx` (Configuration) | Tabs: Settings · Number series · Approvals · Labour cost · Depot profiles · Labels · Client depots · Billing documents (§3) |
| `src/lib/auth/nav.ts` | Route rows of §2; drop the `/settings/notifications` row |

### Pages to add
None as routes. The Configuration tabs live on `/settings?tab=<id>` (tab ids below); the Integrations tabs on `/settings/integrations?tab=<id>`.
Put each tab in its own component under a new folder `src/components/settings/` (e.g. `SettingsTab.tsx`, `NumberSeriesTab.tsx`,
`ApprovalPoliciesTab.tsx`, `LabourRatesTab.tsx`, `DepotProfilesTab.tsx`, `LabelsTab.tsx`, `ClientDepotsTab.tsx`,
`BillingDocumentsTab.tsx`, and under `src/components/settings/integration/` one file per integration tab).
New async repos: `src/lib/repos/http/{setup,integration,users,profile,master-settings}.ts`, typed from the generated schema.

### Pages / features to drop
| What | Why |
|---|---|
| `src/app/settings/notifications/page.tsx`, its nav item and route row | #3 / #39: personal notifications hidden (no subscriptions in the API) |
| Profile photo (profile), company logo (company) | G-M12-02, G-M12-28; #39 company read-only; owner 2026-12-15: no logo on documents yet |
| "Department" select on profile | G-M12-05: roles + depots replace it |
| Currency select on language page | G-M12-12: money always carries its own `currencyCode` |
| Configuration cards "Pricing Configuration", "Security Settings", "Master Data", "Email Templates" | G-M12-32, #39 (security card dropped, no templates), #13 (shared masters are kept in the master-data admin) |
| "Live API key" box with show / copy / regenerate | #39 wants API keys by the tenant admin, but the contract has no route that issues one (§11-1). Replace with the API clients tab |
| Seed vendors (INTTRA, SendGrid, Bangkok Bank …) and "View Docs" | G-M12-41, G-M12-45 |
| In-memory `src/lib/repos/users.ts`, `src/lib/repos/integrations.ts` | replaced by the http repos; remove them from `repos/index.ts` |

## 2. Settings layout and permissions

Nav (`layout.tsx`): **Personal** Profile, Language, Display. **Admin** Users, Company, Configuration, Cleaning bays (`/settings/cleaning-bays`,
built by prompt 16 §3.4 — keep it, only check the nav entry sits in this group), Integrations.

| Route | Access (route table) |
|---|---|
| `/settings/profile`, `/settings/language`, `/settings/display`, `/settings/company` | everyone |
| `/settings/users` | `platformCan('admin.user.manage')` |
| `/settings/cleaning-bays` | `can('repair.cleaning.view')` (prompt 16; per depot) |
| `/settings` | any of: `canTenantWide('repair.setup.manage')`, `canTenantWide('repair.client_depot.manage')`, `platformCan('mdm.config.view')`; fallback `/settings/profile` |
| `/settings/integrations` | any of: `canTenantWide('repair.integration.view')`, `canTenantWide('repair.edi.view')`, `platformCan('notification.channel.manage')` |

Each tab inside a page shows only when its own permission (named per tab below) is held. Setup, integration and client depots are
**tenant-wide only** (prompt 10): a depot grant answers 403, so use `canTenantWide`. Cleaning bays (#29) are per depot (`can`) and keep
their own page from prompt 16.

## 3. `/settings` — Configuration tabs

Every tab: loading / error (`ErrorState` with the `ApiError`) / empty states; every write sends the `rowVersion` it read; 409
`concurrency_conflict` → "Someone changed this" with Reload, keeping what was typed; 409 `duplicate` → title above the form; 400 → messages
under the fields; 403 → "You do not have permission for this". Depot names come from `useDepot().branches`.

### 3.1 Tab `settings` — Repair settings (`canTenantWide('repair.setup.manage')` to edit; reads are open)

Data:
- `GET /api/repair/setup/catalogue` → `SetupCatalogueResponse.settings[]` `{settingCode, valueType, defaultValue, description, min, max,
  allowedValues, tenantOnly, isEmailList}`.
- `GET /api/repair/setup/settings/effective?branchId=` → `EffectiveSettingsResponse.settings[]` `{settingCode, valueType, value, source, description}`
  (`source` = BRANCH / TENANT / DEFAULT). No `branchId` = tenant-wide view.
- `GET /api/repair/setup/settings` → `RepairSettingDto[]` `{repairSettingId, branchId, settingCode, settingValue, valueType, description,
  isKnown, rowVersion}`: the stored rows, needed for the `rowVersion` of a save and the id of a delete.

Screen: a scope switch "Tenant-wide" / "This depot" (the header depot; hidden with "All depots"). One row per catalogue setting, grouped
(UI-only grouping by code): Estimates & approvals (`ESTIMATE_VALIDITY_DAYS`, `MAKER_CHECKER_REQUIRED`, `PHOTO_ANGLES_ENFORCED`,
`DEFAULT_BILLING_TRIGGER`, `AUTO_RELEASE_CHARGES`) · SLA (`SLA_*`) · Charge codes (`REPAIR_CHARGE_CODE`, `CLEANING_CHARGE_CODE`,
`CALLOUT_CHARGE_CODE`, `PTI_CHARGE_CODE`, `PRE_COOL_CHARGE_CODE`, `SURVEY_CHARGE_CODE`) · Labour and overtime, A7 (`WORK_DAY_START`,
`WORK_DAY_END`, `OVERTIME_ON_SUNDAY`, `OVERTIME_ON_HOLIDAYS`, `LABOUR_ROUNDING_MINUTES`) · After-hours, #37 (`AFTER_HOURS_*`) · Margin, #22
(`OVERHEAD_PCT`, `MARGIN_TARGET_PCT`) · Tests and alerts, C12 (`EXPIRED_TEST_HOLD*`, `ATP_VALID_MONTHS`, `INCIDENT_ALERT_EMAILS`,
`TEST_DUE_ALERT_EMAILS`, `TEST_DUE_ALERT_DAYS`, `TEST_DUE_ALERT_HOUR`, `TEST_DUE_ALERT_ROLES`) · Parts and purchasing
(`NEGATIVE_STOCK_ALLOWED`, `DIRECT_RECEIPT_LIMIT`, `VENDOR_BILL_MATCH_TOLERANCE_PCT`) · Vendor bill export, C10 (`VENDOR_BILL_EXPORT_FORMAT`,
`VENDOR_BILL_EXPORT_LAYOUT`, `SAP_B1_ACCOUNT_CODE`, `SAP_B1_TAX_CODE`) · Exchange rate, R24 (`FX_RATE_TYPE`, `FX_RATE_DAY`) · Cleaning
(`CLEANING_STANDARD_MINUTES`) · Tenant (`REPAIR_TENANT_KIND`, `AUTO_OPEN_*`) · Other (any code not in the map, so a new setting still shows).

Each row: description, effective value, a source badge (Depot / Tenant / Default), the default. Editor by type:
- `BOOL` switch · `INT` / `DECIMAL` number with `min` / `max` · `CODE` select of `allowedValues` · `isEmailList` address chips (comma list).
- Time-of-day codes (`WORK_DAY_START`, `WORK_DAY_END`, `AFTER_HOURS_START`, `AFTER_HOURS_END`, `TEST_DUE_ALERT_HOUR`): an `HH:mm` input
  that may be emptied (except `TEST_DUE_ALERT_HOUR`). The catalogue does not flag these: keep the list in one constant marked
  `// GAP 26-2: catalogue has no isTimeOfDay / allowEmpty`.
- Charge-code settings: free text that may be empty; hint "Empty = the tenant's only active charge code of this kind (master data)".
- `TEST_DUE_ALERT_ROLES`: multi-select of role codes from Platform `GET /api/roles` (active roles whose `roleCode` starts with `REPAIR_`),
  plus free entry (the server also accepts permission codes such as `repair.unit.manage`); saved as a comma list. Hint: "The users of these
  roles at the depot (or tenant-wide) get the daily test-due summary. Its language is the depot profile's document language."
- `VENDOR_BILL_EXPORT_LAYOUT`, `CLEANING_STANDARD_MINUTES`: text area with the format hint from `description`.
- `tenantOnly` rows: no "This depot" editing (read-only in depot scope with the hint "One value for the whole tenant").
- Stored rows with `isKnown = false` (e.g. `COSTING_METHOD`): listed read-only under "Retired".

Actions:
- Save: `PUT /api/repair/setup/settings/{settingCode}` body `SaveSettingRequest {branchId, value, rowVersion?}` (`branchId` null =
  tenant-wide; `rowVersion` of the stored row at that scope, none when it does not exist) → `RepairSettingDto`. 400 `errors.value` (the
  server's text: "A time of day, HH:mm", "Between 1 and 365." …); 404 unknown code; 409.
- Reset a depot override: `DELETE /api/repair/setup/settings/{repairSettingId}?rowVersion=` → 204; the depot falls back to the tenant
  value. Tenant rows cannot be removed: no Reset on them.
- "Initialise defaults" (header button): `POST /api/repair/setup/initialize` → `{seriesAdded, settingsAdded}`; toast with the two numbers.
- After-hours preview under the After-hours group: `GET /api/repair/setup/after-hours?branchId=&at=` → `AfterHoursResponse {branchId,
  localTime, triggers[], isAfterHours, window}`; a date-time input "Check a moment" shows the triggers (AFTER_HOURS / WEEKEND / HOLIDAY).
- Holidays (read-only, for overtime and after-hours): `GET /api/master/public-holidays?year=&branchId=` → `PublicHolidayResponse[]`
  (`holidayDate`, `nameEn`, `nameLocal`, `isHalfDay`, `branchId`); hint "Kept in master data". Hide the list on 403.

### 3.2 Tab `number-series` (`canTenantWide('repair.setup.manage')`)

- `GET /api/repair/setup/number-series` → `NumberSeriesDto[]`; known codes from `catalogue.series[]` `{seriesCode, prefix, description, phase}`.
- Table: series code + description, scope (Tenant or depot), `prefix`, `separator`, `includeBranchCode` (read-only, §11-3),
  `countPerBranch`, `datePartFormat` (NONE YYYY YY YYYYMM YYMM), `resetPeriod` (NEVER YEARLY MONTHLY), `numberLength`, `startNumber`,
  `isGapFreeRequired`, `isActive`, `example`. `hasIssuedNumbers` → `resetPeriod` and `countPerBranch` disabled with "Locked: numbers were issued".
- Client check before save (the server refuses too): YEARLY needs a date part; MONTHLY needs YYYYMM or YYMM.
- Add a depot override: `POST /api/repair/setup/number-series` `CreateNumberSeriesRequest` (series code from the catalogue, `branchId`).
- Edit: `PUT /api/repair/setup/number-series/{numberSeriesId}` `UpdateNumberSeriesRequest` (with `rowVersion`; code and branch fixed).
- Remove: only a depot override with `hasIssuedNumbers = false`: `DELETE …/{numberSeriesId}?rowVersion=` → 204. Otherwise offer "Switch off"
  (`isActive = false`).

### 3.3 Tab `approvals` (`canTenantWide('repair.setup.manage')`)

- `GET /api/repair/setup/approval-policies?documentType=` → `ApprovalPolicyDto[]`. Document types from `catalogue.approvalDocumentTypes[]`
  `{documentType, description, defaultPermission}` (ESTIMATE, PRICE_OVERRIDE, PURCHASE_ORDER, STOCK_ADJUSTMENT, WORK_ORDER_SUBLET,
  VENDOR_BILL, CHARGE_RELEASE); permissions from `catalogue.permissions[]`.
- One section per document type: steps by `approvalLevel`, `minAmount` + `currencyCode`, `requiredPermission`, scope (tenant / depot),
  `description`, `isActive`.
- Add: `POST …/approval-policies` `CreateApprovalPolicyRequest` (`requiredPermission` defaults to the type's `defaultPermission`); 409
  `duplicate` = the same type, level and scope exists. Edit: `PUT …/{approvalPolicyId}` `UpdateApprovalPolicyRequest` (type and branch fixed:
  "remove and add instead"). Remove: `DELETE …/{approvalPolicyId}?rowVersion=` → 204.

### 3.4 Tab `labour` — labour cost rates, A7 (`canTenantWide('repair.setup.manage')`)

- `GET /api/repair/setup/labor-cost-rates?tradeCode=&branchId=&asOf=` → `LaborCostRateDto[]`. Trades: Platform
  `GET /api/master/code-lists/REPAIR_TRADE`.
- Table per trade and scope: `costPerHour`, `otCostPerHour` (overtime, used outside `WORK_DAY_START..END`, on Sundays / holidays when those
  settings are on), `currencyCode`, `effectiveFrom`, `effectiveTo`, `remarks`. Toggle "In force today" sends `asOf=<depot today>`.
- "New rate from …": `POST` `CreateLaborCostRateRequest` (the rate in force ends the day before; say so in the dialog).
- Correct: `PUT …/{laborCostRateId}` `UpdateLaborCostRateRequest` (amounts, `effectiveTo`, remarks; start date fixed).
- Remove: only the latest rate of a trade: `DELETE …?rowVersion=` → 204; the one before reopens. Hide Remove on older rows.

### 3.5 Tab `depots` — depot profiles (read: everyone; edit: `canTenantWide('repair.setup.manage')`)

- `GET /api/repair/setup/depot-profiles` → `DepotProfileDto[]`, joined to the active branches (`useDepot().branches`): a branch with no
  profile shows "Not set up" and an "Set up" button.
- Fields: `yardSource` (GECKO_TOS / CONNECTOR / STANDALONE; `yardConnectorId` when CONNECTOR: connectors with direction IN or BOTH),
  `billingMode` (GECKO_REVENUE / CHARGE_EXPORT; `chargeExportConnectorId` when CHARGE_EXPORT: connectors OUT or BOTH, same depot, not
  DISABLED), `timeZoneId`, `countryCode`, `currencyCode`, `documentLanguage` (also the language of the test-due mail), `dimensionUnit`
  (CM / INCH), `isActive`.
- Save: `PUT /api/repair/setup/depot-profiles/{branchId}` `SaveDepotProfileRequest` (with `rowVersion` when the profile exists). A save
  without `chargeExportConnectorId` keeps the stored connector; "Remove connector" sends `clearChargeExportConnector: true` and no id
  (both together = 400 on `chargeExportConnectorId`).

### 3.6 Tab `labels` — B17 (read: everyone; edit: `canTenantWide('repair.setup.manage')`)

- `GET /api/repair/setup/labels/keys` → `LabelKeyDto[] {labelKey, kind (REPORT | DOCUMENT), english}`.
- `GET /api/repair/setup/labels?branchId=&prefix=` → `RepairLabelDto[] {repairLabelId, branchId, labelKey, labelText, updatedAt, rowVersion}`
  (tenant rows + that depot's rows).
- Grid: key, built-in English, tenant text, depot text (column only when a depot is picked). Filters: kind, prefix (e.g.
  `report.CASE_BOARD.`, `doc.SURVEY.`), text search on key / English (client-side; the key list is small).
- Edit inline: `PUT /api/repair/setup/labels` `SaveLabelRequest {labelKey, labelText, branchId?, rowVersion?}`. Remove:
  `DELETE /api/repair/setup/labels/{repairLabelId}?rowVersion=` → 204 ("back to the tenant text or the built-in English").

### 3.7 Cleaning bays (#29) — page of prompt 16, not a tab

Bays are under Settings as `/settings/cleaning-bays` (prompt 16 §3.4: list, add, edit, state with reason, capabilities from
`CLEANING_BAY_CAPABILITY`). Nothing new here: check the page opens from the Admin group, keeps the header depot, and that a depot-only user
(`depotmgr`) sees only their depot's bays. If prompt 16 is not done yet, do not build it here: leave the nav entry out and note it in the
RESULT file.

### 3.8 Tab `client-depots` — contractor mode, #39 (`canTenantWide('repair.client_depot.manage')`)

- `GET /api/repair/setup/client-depots?status=&clientPartyCode=` → `ClientDepotDto[]`; `GET …/{clientDepotId}`.
- When `REPAIR_TENANT_KIND` (effective, tenant) is DEPOT_OPERATOR, show a note: "Client depots start serving only for a REPAIR_CONTRACTOR
  tenant (Settings tab)".
- Form = `SaveClientDepotRequest`: branch (one client depot per branch → 409 `duplicate`), `clientDepotCode`, `depotName`,
  `clientPartyCode`, `validFrom` / `validTo`, `intakeChannel` (PORTAL / EMAIL → `intakeEmail` / CONNECTOR → `intakeConnectorId`),
  `reportChannel` (PORTAL / NONE / EMAIL → `reportEmails` / WEBHOOK → `reportWebhookSubscriptionId` / CONNECTOR → `reportConnectorId`),
  `reportEventTypes` (from `GET /api/repair/integration/catalogue` `outboundEvents`), `estimateRoute` (DEPOT / OWNER_ON_BEHALF),
  `billToDefault` (CLIENT_DEPOT / OWNER), `ownerBillingAllowed`, `currencyCode`, `facilityCode`, `unLocode`, `contractRef`,
  `tariffScheduleNo`, `remarks`. Create: `POST` (DRAFT). Change: `PUT …/{id}` with `rowVersion` (ENDED → 422).
- Status flow (`status` DRAFT → ACTIVE ⇄ SUSPENDED → ENDED): DRAFT: Activate · ACTIVE: Suspend (reason), End · SUSPENDED: Resume, End ·
  ENDED: read-only. `POST …/{id}/activate|suspend|resume|end` body `ClientDepotActionRequest {rowVersion, reason?, validTo?}` (End: `validTo`,
  default today). 422 → the rule's text near the button.
- History: `GET /api/repair/setup/client-depots/{id}/audit` → `RepairAuditResponse` in the shared audit timeline (prompt 27 §5).

### 3.9 Tab `billing-docs` — invoice form, WHT and FX of Revenue (shared batch 8) (`platformCan('mdm.config.view')` to see, `mdm.config.manage` to edit)

- `GET /api/master/settings?owningModule=REVENUE&branchId=` → `TenantSettingResponse[] {settingKey, value, tenantValue, branchValue,
  defaultValue, valueType, allowedScope, owningModule, descriptionEn, resolvedFrom, tenantRowVersion, branchRowVersion}`.
- Show these keys (others of REVENUE are not M&R's): `revenue.invoice_form.copies`, `.titles` (JSON), `.amount_in_words`, `.signatures`
  (JSON), `.terms_text`, `.no_tax_id_text`; `billing.repair_wht_rate`, `billing.repair_wht_rate_by_kind` (JSON, e.g. `{"PTI":3}`);
  `revenue.fx_rate_type`, `revenue.fx_rate_day`, `revenue.base_currency`. Header note: "Invoice PDFs carry no logo yet."
- JSON values: a text area with a parse check before save. `allowedScope` TENANT → no depot editing.
- Save: `PUT /api/master/settings` `SaveTenantSettingRequest {settingKey, settingValue, branchId?, rowVersion?}` (`settingValue` null clears;
  `rowVersion` = `tenantRowVersion` or `branchRowVersion` of the scope). Note beside the FX keys: "These rule M&R invoices (Revenue). The
  rate of estimates and receipts is the Settings tab's FX_RATE_TYPE / FX_RATE_DAY."

## 4. `/settings/integrations` tabs

All Repair integration routes are tenant-wide: view `canTenantWide('repair.integration.view')`, change `…integration.manage`, retry /
ignore / cancel `…integration.resolve`. Kinds, auth kinds, domains and event lists: `GET /api/repair/integration/catalogue` →
`IntegrationCatalogueDto {connectorKinds, pushedKinds, authKinds, codeMapDomains, inboundEvents, outboundEvents, exceptionCodes}`.

| Tab id | Data | Actions |
|---|---|---|
| `connectors` | `GET /integration/connectors` → `ConnectorDto[]`: code, name, kind, direction (IN OUT BOTH), environment (TEST PRODUCTION), status (DRAFT ACTIVE PAUSED DISABLED), health badge from `health.healthStatus` (UNKNOWN HEALTHY DEGRADED DOWN) with `lastSuccessAt`, `consecutiveFailures`, `lastErrorText`; one: `GET …/{connectorId}` | Create `POST` `SaveConnectorRequest` (DRAFT); edit `PUT …/{id}` (rowVersion; code fixed); `POST …/{id}/activate`, `/pause`, `/disable` with `StatusChangeRequest {rowVersion, reason?}` (reason required to disable). `credentialRef` is a reference to a stored secret, never the secret. Link "Connector health report" → `/reports/CONNECTOR_SLA` (prompt 27) |
| `code-maps` | `GET /integration/code-maps?connectorId=&domain=` → `CodeMapDto[]` | `POST` / `PUT …/{codeMapId}` `SaveCodeMapRequest {domain, externalCode, geckoCode, connectorId?, direction, description?, isActive, rowVersion?}`; `DELETE …?rowVersion=` → 204 |
| `webhooks` | `GET /integration/webhooks` → `WebhookSubscriptionDto[]` (status ACTIVE PAUSED DISABLED, `disabledReason`) | `POST` / `PUT …/{webhookId}` `SaveWebhookRequest {name, endpointUrl (https), secretRef, eventTypes[] from catalogue.outboundEvents, branchId?, apiVersion}`; `POST …/{webhookId}/status/{ACTIVE|PAUSED|DISABLED}` `StatusChangeRequest` (reason to disable); `DELETE …?rowVersion=` → 204; "Deliveries" opens the `outbound` tab filtered by `webhookSubscriptionId` |
| `api-clients` | `GET /integration/api-clients` → `ApiClientDto[] {clientName, identityClientId, scopes[], allowedBranchIds, rateLimitPerMinute, status (ACTIVE SUSPENDED REVOKED), expiresAt}` | `POST` / `PUT …/{apiClientId}` `SaveApiClientRequest`; `DELETE …?rowVersion=` → 204. **No secret is shown or issued** here: say "The client secret is issued by Gecko support" until Backend gap §7-1 is closed. `// GAP 26-1` |
| `inbound` | `GET /integration/inbound?status=&connectorId=&containerNo=` paged, `sort` (eventType containerNo occurredAt receivedAt status statusAt attemptCount) → `InboundEventDto`; default filter `status=EXCEPTION` (the exception queue); one with raw payload: `GET …/{inboundEventId}` | `POST …/{id}/retry` (after fixing a code map / master data), `POST …/{id}/ignore`; show `exceptionCode` + `exceptionText` |
| `outbound` | `GET /integration/outbound?status=&connectorId=&webhookSubscriptionId=` paged, `sort` → `OutboundEventDto` (status READY SENDING SENT ACKED FAILED CANCELLED, `attemptCount` / `maxAttempts`, `nextAttemptAt`, `lastError`) | `POST …/{id}/retry` (FAILED), `POST …/{id}/cancel` (READY or FAILED) |
| `edi` | `canTenantWide('repair.edi.view')`: `GET /api/repair/edi/inbound?status=` paged (NEW APPLIED EXCEPTION IGNORED), `sort` → `EdiInboundDto` | `canTenantWide('repair.edi.resolve')`: "Apply new replies now" `POST /edi/inbound/apply` → `EdiApplyResult {applied, exceptions, taken}`; on an EXCEPTION `POST /edi/inbound/{id}/resolve` `ResolveEdiRequest {action APPLY (with estimateId: pick a revision of `estimateNo`) or IGNORE (reason)}`. If prompt 12 already built this list, reuse its component |
| `messaging` | `platformCan('notification.channel.manage')`: `GET /api/notification/providers` → `ChannelProviderState[]` (EMAIL / LINE / SMS: `provider`, `enabled`, `implemented`, `settings`, `secrets[] {name, set}`, `lastTest`, `platformDefault`); fields per provider: `GET /api/notification/providers/catalog` (untyped, §11-4) | `PUT /api/notification/providers/{channel}` `ProviderSettingsInput {provider, enabled, settings, secrets}` (a secret: value sets, "" clears, absent keeps; never pre-fill); `POST …/{channel}/test` `{to}` → `ProviderTestResult {ok, error}`; 503 on save → the server's text |

## 5. `/settings/users` — users, invitations, REPAIR_* roles per depot (D8)

Permission: `platformCan('admin.user.manage')` (the whole `/api/users` and `/api/invitations` groups). Platform list parameters as the
client's platform helper sends them (`page`, `pageSize`, `search`, `includeTotal`).

**Roles offered** (#14): `GET /api/roles` → `RoleSummary[]`; offer only active roles whose `roleCode` starts with `REPAIR_` (REPAIR_SURVEYOR,
REPAIR_ESTIMATOR, REPAIR_SUPERVISOR, REPAIR_MANAGER, REPAIR_TECHNICIAN, REPAIR_STOREKEEPER), shown by `displayName`. No roles page, no
custom roles, no permission editing. A user's other roles (tenant admin, TOS, …) show read-only, never removed from here.

Tab **Users**:
- `GET /api/users?search=&status=&branchId=&roleId=&page=&pageSize=&includeTotal=` → `PagedResultOfUserSummary`; `DataTable` server mode.
- Columns: `fullName` (initials avatar), `email`, `userName`, roles (`roles[]` codes → display names), status badge (`ACTIVE` / `INVITED` /
  `DISABLED`) + "Locked" when `isLocked`, depots (`branchCount`), `lastLoginAt`.
- Filters: search (debounced), status, depot (`branchId`), role (`roleId`, REPAIR_* only).

User drawer (`GET /api/users/{userId}` → `UserResponse`):
- Profile: `PUT /api/users/{userId}` `UpdateUserRequest {fullName, phone?, jobTitle?, defaultBranchId?, locale?, timezone?}` (no
  `rowVersion`: last write wins, §11-2). 400 `defaultBranchId` "must be one of the user's branches".
- Sign-in name: `PUT /api/users/{userId}/user-name` `{userName}` (null clears); 409 `duplicate` "already taken".
- Depots: `PUT /api/users/{userId}/branches` `{branchIds[]}` → `UserResponse`.
- **Roles (D8)**: list `roles[] {userRoleId, roleCode, branchId, branchCode}`; scope shown as "All depots" (no `branchId`) or the depot code.
  Add: role (REPAIR_*) + scope "All depots" or one depot → `POST /api/users/{userId}/roles` `{roleId, branchId?}`. A depot the user does
  not have yet: the dialog first adds it (`PUT …/branches` with the current ids + the new one), then assigns; otherwise the server answers
  400 `errors.branchId` "Give the user access to the branch before assigning a role there". 409 `duplicate` = already held at that scope.
  Remove: `DELETE /api/users/{userId}/roles/{userRoleId}` → 204; 409 `in_use` = the tenant's last administrator.
  Note under the list: "A depot role opens that depot's work only; setup, integration and client depots need the role for all depots.
  The user gets the change at their next sign-in or session refresh."
- Password: `POST /api/users/{userId}/password` `ResetUserPasswordRequest {newPassword?, confirmPassword?}` → `ResetUserPasswordResponse`.
  "Type a password" (6–18 characters) or "Generate": a generated `password` is shown **once** with Copy; the user is signed out everywhere.
  409 `INVALID_TRANSITION` (portal / driver logins) → the server's text.
- Disable / Enable: `POST …/disable`, `POST …/enable` → `UserResponse`; Unlock when `lockedUntil` is in the future: `POST …/unlock`.
  Delete: confirm, `DELETE /api/users/{userId}` → 204. 409 `INVALID_TRANSITION` (yourself, wrong status) or `in_use` (last administrator).

Tab **Invitations**: `GET /api/invitations?status=&page=&pageSize=` (PENDING ACCEPTED REVOKED EXPIRED) → `InvitationResponse` (`email`,
`fullName`, `roleCode`, `branchId`, `status`, `expiresAt`, `resentCount`). "Invite user" dialog: email, full name, role (REPAIR_*), depot
(optional = role at that depot) → `POST /api/invitations` `CreateInvitationRequest` → 201 (the e-mail is always sent). Resend:
`POST …/{invitationId}/resend`; Revoke: `DELETE …/{invitationId}` → 204; 409 → the server's text. Drop "preferred language" and "send
welcome email" from today's dialog.

## 6. Personal pages

- **Profile**: `GET /auth/me/profile` → `ProfileResponse {userId, email, userName, fullName, phone, language, jobTitle, userType, company}`.
  Editable: `fullName` (one field; never split), `phone`, `language` (en / th, pattern `^[a-z]{2}(-[A-Z]{2})?$`) → `PUT /auth/me/profile`
  `UpdateProfileRequest`; 400 under the fields. Read-only: e-mail, user name, job title; roles and depots from `/auth/me` (`roles`) and
  `GET /auth/me/branches` (`MyBranch {branchCode, name, isDefault}`). After a save, refresh the session's `/auth/me` so the user block updates.
  Password card: new + confirm only (no current password), helper "6–18 characters" → `POST /auth/password` `ChangePasswordRequest` → 204;
  400 `errors.newPassword` / `errors.confirmPassword`; stays signed in.
  Company card (read-only, #39): `company {name, legalName, taxId, countryCode, defaultCurrency, timezone}`.
- **Language**: `PUT /auth/me/preferences` `MePreferencesRequest {locale}` (null = the company default) → `MePreferencesResponse {locale,
  tenantDefaultLocale}`; also switch the UI language. Time zone: read-only "Times are shown in the depot's time zone (`useDepot().timeZone`)".
- **Company**: `GET /api/master/company?branchId=<header depot>` → `CompanyResponse`: names (EN / local, short), tax id + tax branch,
  registration no., address (EN and Thai), phone, e-mail, website, VAT registration, currency, country. With "All depots", use the user's
  default branch; 404 → "No company set up for this depot". No edit (the PUT exists but #39 keeps it read-only here).

## 7. Mock

Add handlers (follow the router / handlers / fixtures pattern of `src/lib/api/mock/`) for every route above, answering the generated schema
types exactly:
- Repair setup: catalogue (the real setting codes, types, ranges and the 7 approval document types listed in §3; at least 10 series),
  settings / effective (source BRANCH / TENANT / DEFAULT computed from the stored rows), save (checks of §3.1: `HH:mm`, min / max,
  allowedValues, `tenantOnly` with a branch → 400 `errors.branchId`), override delete, initialize, after-hours, number series (lock when
  `hasIssuedNumbers`, YEARLY / MONTHLY date-part rule → 400), approval policies (duplicate → 409 `duplicate`), labour rates (create ends the
  previous; delete non-latest → 409), depot profiles (charge-export pair rule → 400), labels + keys, client
  depots (status flow; activate while tenant kind is DEPOT_OPERATOR → 422).
- Integration: catalogue, connectors (+ status changes), code maps, webhooks, api clients, inbound (≥ 60 rows, some EXCEPTION) and
  outbound (≥ 60, some FAILED) paged + sorted, retry / ignore / cancel state rules, EDI inbound + apply + resolve.
- Platform: `/auth/me/profile` GET / PUT, `/auth/me/preferences`, `/auth/me/branches`, `/auth/password` (6–18 → else 400 `WEAK_PASSWORD`),
  `/api/master/company`, `/api/master/settings` (REVENUE keys of §3.9), `/api/master/public-holidays`, `/api/master/code-lists/REPAIR_TRADE`,
  `/api/roles` (the six REPAIR_* roles + OWNER, ADMIN, a TOS role), `/api/users` (≥ 60 users, paged, filters incl. `roleId`), the user
  sub-routes with the 400 / 409 rules of §5, `/api/invitations`, `/api/notification/providers` (+ catalog, test).
- Every write checks `rowVersion` (stale → 409 `concurrency_conflict`; missing where required → 400 `errors.rowVersion`); DELETE → 204.
- Access (prompt 10 mock users): `owner` also holds `admin.user.manage`, `mdm.config.view`, `mdm.config.manage`,
  `notification.channel.manage`; `manager` holds all `repair.*` tenant-wide but none of those platform codes; `depotmgr` gets 403 on every
  setup / integration / client-depot route (bays: prompt 16's mock).

## 8. Tests

1. Contract: every new mock answer conforms to the OpenAPI schema (`scripts/contract-check.ts` covers the new routes).
2. Settings editor: input kind chosen from `valueType` / `allowedValues` / `isEmailList` / the time-of-day list; `tenantOnly` hides depot
   scope; Reset only on a BRANCH row; save sends the stored row's `rowVersion` of that scope.
3. Number series lock and date-part rules; labour "Remove" only on the latest rate.
4. Users: role picker offers only `REPAIR_*`; adding a depot role for a depot the user lacks calls `PUT …/branches` before `POST …/roles`.
5. Permissions per mock user: `owner` sees every Settings item and tab; `manager` sees Configuration and Integrations but not Users, Billing
   documents or Messaging; `depotmgr` sees only Profile, Language, Display, Company and Cleaning bays; `/settings/notifications`
   is in no route row and no nav entry.
6. Source check: no import of `repos/users` or `repos/integrations` remains.

## 9. Acceptance

Mock mode (`NEXT_PUBLIC_REPAIR_API_MOCK=1`):
1. `owner` → Settings → Profile: change the name, save, the top-bar user block shows the new name. Change password with 5 characters → the
   field error; with 8 → success, still signed in.
2. Language → Thai → saved (reload keeps it). Company → read-only card, no inputs.
3. Users → filter role REPAIR_ESTIMATOR → open a user → add REPAIR_MANAGER at a depot the user lacks → the depot is added and the role shows
   with that depot code. Add the same again → "already holds". Generate a password → shown once with Copy; reopen → not shown.
4. Invitations → invite with a depot → listed PENDING → Resend → Revoke.
5. Configuration → Settings: switch to "This depot", set `WORK_DAY_START` 08:00 → badge "Depot"; Reset → badge "Tenant". Type 25:00 → the
   server message. Set `TEST_DUE_ALERT_ROLES` to two roles → saved as a comma list.
6. Number series: a series with issued numbers has reset period locked. Approvals: add the same step twice → duplicate message.
7. Labour cost: new rate from next month → the current rate shows an end date of the day before.
8. Depot profiles: billing mode CHARGE_EXPORT → pick a connector → save; Remove connector → cleared.
9. Labels: set a report heading for the depot → Remove → the English shows again.
10. Settings → Cleaning bays (prompt 16 page) opens from the Admin group with the header depot.
11. Client depots: create → DRAFT → Activate while tenant kind is DEPOT_OPERATOR → the 422 text.
12. Integrations: inbound EXCEPTION → Retry; outbound FAILED → Cancel; webhook Disable without a reason → refused.
13. Dev toolbar "next call 409" on any save → "Someone changed this" with Reload, typed values kept.
14. Sign in as `manager`, `depotmgr`: the menus of test 5 above.

Real API (local Platform 5100 + Repair 5500, SCT-TEST tenant, logins as in prompt 01 / RESULT_01 — ask the owner for the password; never a
real customer's login): steps 1, 3, 5, 6, 8, 12 with the SCT-TEST owner; one depot-only user (assign a REPAIR_* role at one depot in step 3,
sign in as that user) gets "no permission" on Configuration and sees only that depot's bays. Do not change settings that other tests rely
on: put every changed value back.

## 10. Out of scope / later

- Personal notification subscriptions (#3, #39 hidden; G-M12-07 PHASE2). E-mail templates (#39). Security / 2FA card (#39 dropped).
- Custom roles and the role / permission editor (#14: seeded REPAIR_* roles only; the API has `/api/roles` CRUD, not used).
- Company edit and logo (#39 read-only; owner 2026-12-15 no logo yet). Master data pages for customers, codes, suppliers (#13).
- Issuing API keys / client secrets (#39 agreed, contract lacks it: §11-1).
- Vendor bill export CUSTOM layout field picker (`GET /vendor-bills/export/fields`) belongs to prompt 19; here the setting is a text area.

## 11. Backend gaps found

1. **API keys (#39).** No route in the M&R contract issues or shows a client secret. Identity has `/api/api-tokens` (list / create with the
   secret shown once / pause / revoke; permission `admin.apitoken.manage`) but it is **not exported** into `platform-api.json`, and Repair's
   `/integration/api-clients` only records an `identityClientId`. Needed: export `/api/api-tokens` (or a secret-issuing action on an API
   client) and confirm the Repair API accepts that token. Meanwhile: `// GAP 26-1`, the API clients tab without secrets.
2. `UpdateUserRequest` has no `rowVersion` (G-M12-22): two admins editing a user — last write wins.
3. `NumberSeriesDto.includeBranchCode` is not in `CreateNumberSeriesRequest` / `UpdateNumberSeriesRequest`: shown read-only.
4. `GET /api/notification/providers/catalog` answers 200 with no schema (G-M00-34): the provider form fields are read untyped.
5. `SettingCatalogueItem` has no `isTimeOfDay` / `allowEmpty` (the backend's `SettingDefinition` has both): the UI hard-codes the five
   time-of-day codes and the empty-allowed charge codes (`// GAP 26-2`). Also no flag that `TEST_DUE_ALERT_ROLES` is a role / permission list.
