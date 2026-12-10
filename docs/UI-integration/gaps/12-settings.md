# Gap 12 — settings

Personal preferences and the admin pages: users, company, configuration, integrations. Pages: `/settings` (Configuration),
`/settings/profile`, `/settings/notifications`, `/settings/language`, `/settings/display`, `/settings/users`, `/settings/company`,
`/settings/integrations` (+ `app/settings/layout.tsx`). APIs: Repair `/api/repair/setup/*`, `/api/repair/integration/*`; Platform `/api/users`,
`/api/invitations`, `/api/roles`, `/api/permissions`, `/api/notification/providers`, `/api/master/company`, `/auth/*`. Phase B, 2026-11-28.

Repair paths below drop `/api/repair`. Today only `/settings/users` (`userRepo.list`) and `/settings/integrations` (`integrationRepo.list`)
read anything; every Save button waits 1 s and saves nothing.

## Settings layout

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size S/M/L |
|---|---|---|---|---|---|---|---|
| G-M12-01 | layout | Left nav: Personal (Profile, Notifications, Language, Display) + Admin (Users, Company, Configuration, Integrations) for everyone | Repair `GET /access` (`repair.setup.manage`, `repair.integration.view` / `.manage`); `MeResponse.permissions` (`admin.user.manage` for users / roles) | RESHAPE | Show Admin items only with the permission: Users → `admin.user.manage`; Configuration → `repair.setup.manage`; Integrations → `repair.integration.view` | none | S |

## `/settings/profile`

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size S/M/L |
|---|---|---|---|---|---|---|---|
| G-M12-02 | profile | Profile photo: Change / Remove (JPG, PNG, GIF ≤ 2 MB) | No user photo in Identity (`UserResponse` has no avatar) | UI-ONLY | Drop; show initials | none | S |
| G-M12-03 | profile | First name, Last name, Phone, Job title (fixed "John", "Doe" …) + Save | Read: `GET /auth/me` (`firstName`, `lastName`, `email`); write only via admin `PUT /api/users/{userId}` `UpdateUserRequest {fullName, phone?, jobTitle?, defaultBranchId?, locale?, timezone?}` — the whole `/api/users` group needs `admin.user.manage` | MISSING | Show the fields from `/auth/me`; one "Full name" field (the API stores `fullName`, not first / last). Until a self-service route exists the page is read-only for non-admins | `GET /auth/me/profile` + `PUT /auth/me/profile {fullName, phone, jobTitle, locale, timezone, defaultBranchId}` (own record, no admin permission) | M |
| G-M12-04 | profile | Email address (disabled, "contact admin to change") | `MeResponse.email` | EXISTS | Show `email` read-only (and `userName` when set) | none | S |
| G-M12-05 | profile | Department select (Operations, Survey, Repair, Cleaning, Admin) | No department; what a user does comes from roles (`MeResponse.roles`) and branches | UI-ONLY | Replace with read-only "Roles" and "Depots" (`/auth/me` `roles`, `branches`) | none | S |
| G-M12-06 | profile | Change password: Current / New / Confirm, "at least 8 characters", Update Password | `POST /auth/password` `ChangePasswordRequest {newPassword, confirmPassword}` → 204; 400 `WEAK_PASSWORD` (owner 2026-10-10: no current password; office rule 6–18 characters) | RESHAPE | Drop "Current password"; helper "6–18 characters"; show `errors.newPassword` / `errors.confirmPassword` from the 400; the session stays signed in | none | S |

## `/settings/notifications`

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size S/M/L |
|---|---|---|---|---|---|---|---|
| G-M12-07 | notifications | Per-user switches: Email (survey completed, quote approved, low stock, invoice paid, daily summary, emergency), Push (job updates, assigned to me, mentions, emergency), SMS (emergency, approval requests) | No per-user notification preferences anywhere. Platform `GET/PUT /api/notification/providers` is the **tenant's channel provider** (EMAIL / LINE / SMS), not a subscription. Repair sends no such notifications yet (TODO_BACKEND: no reminder / CRITICAL-incident notifications) | PHASE2 | Hide the page (or show "coming later") until events and subscriptions exist | Notification subscriptions per user and event (`GET/PUT /api/notification/subscriptions`) + Repair raising the events — owner decides which | L |
| G-M12-08 | notifications | (admin side, not on any page) which provider sends e-mail / LINE / SMS | Platform `GET /api/notification/providers` → `ChannelProviderState[] {channel, provider, enabled, implemented, settings, secrets[] {name, set}, lastTest, platformDefault}`; `GET /api/notification/providers/catalog` (fields per provider; untyped); `PUT /api/notification/providers/{channel}` `ProviderSettingsInput {provider, enabled, settings, secrets}` (secret "" clears, absent keeps); `POST …/{channel}/test` `{to}` → `ProviderTestResult {ok, error}` | EXISTS | Put this on the Integrations admin page (next to G-M12-41), not on the personal page | Type `/providers/catalog` (G-M00-34) | M |

## `/settings/language` and `/settings/display`

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size S/M/L |
|---|---|---|---|---|---|---|---|
| G-M12-09 | language | Display language EN / TH / VI + Save | `UserResponse.locale` (admin-only write, G-M12-03) | MISSING | Read the user's `locale`; save through the self-service route; meanwhile keep the choice in the browser | Same route as G-M12-03 (`locale`) | S |
| G-M12-10 | language | Timezone select | `UserResponse.timezone` (user); depot time is `DepotProfileDto.timeZoneId` / `BranchResponse.timezone` | MISSING | Default to the depot's `timeZoneId`; a personal override only through G-M12-03 | Same route as G-M12-03 (`timezone`) | S |
| G-M12-11 | language | Date format, time format, number format, preview | none | UI-ONLY | Keep as browser-only display preferences derived from the locale (no API) | none | S |
| G-M12-12 | language | Currency select (THB / USD / EUR) | Money always comes with its own `currencyCode`; the depot's currency is `DepotProfileDto.currencyCode` | UI-ONLY | Drop: never convert or relabel amounts by a user preference | none | S |
| G-M12-13 | display | Theme (light / dark / system), density, sidebar default state, remember sidebar | none | UI-ONLY | Keep as browser-only preferences (localStorage); "Save" just stores locally | none | S |

## `/settings/users`

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size S/M/L |
|---|---|---|---|---|---|---|---|
| G-M12-14 | users | User list from seed (`USR-001` ids), count "N users" | `GET /api/users` paged (`Page, PageSize, Search, IncludeTotal, status, branchId`) → `PagedResultOfUserSummary {items: UserSummary[], totalCount, totalPages, hasMore}`; `UserSummary {userId, email, userName, fullName, jobTitle, userType, status, isLocked, lastLoginAt, branchCount, roles[]}` | EXISTS | Load page by page; count = `totalCount`; ids are guids | none | S |
| G-M12-15 | users | Columns: avatar + name, email, one role pill, status Active / Inactive | `fullName`, `email`, `roles[]` (codes, several), `status` (`ACTIVE`, `INVITED`, `DISABLED`), `isLocked`, `lastLoginAt` | RESHAPE | Role column lists every role code (display name via `GET /api/roles`); status badge from the API values + a "Locked" badge from `isLocked`; add "Last sign-in" | none | S |
| G-M12-16 | users | Search box (name / email, client-side) | `Search` query (contains-match on code / name / email) | EXISTS | Send `Search` to the server (debounced) | none | S |
| G-M12-17 | users | Role filter (Admin, Approver, Surveyor, Estimator, Manager, Finance) | No role filter on `GET /api/users`; roles are the tenant's (`GET /api/roles` → `RoleSummary {roleId, roleCode, displayName, isSystem, isTenantAdmin, userCount}`; Repair seeds `REPAIR_SURVEYOR`, `REPAIR_ESTIMATOR`, `REPAIR_SUPERVISOR`, `REPAIR_MANAGER`, `REPAIR_TECHNICIAN`, `REPAIR_STOREKEEPER`) | MISSING | Fill the filter from `/api/roles` (not the UI's seven roles); hide it until the API filters **Owner 2026-11-30: seeded REPAIR_* roles only.** | `roleId=` query on `GET /api/users` | S |
| G-M12-18 | users | Status filter (Active / Inactive) | `status` query (`ACTIVE`, `INVITED`, `DISABLED`) | RESHAPE | Options from the API statuses | none | S |
| G-M12-19 | users | (missing) depot filter | `branchId` query | EXISTS | Add a depot filter (branches from `/api/branches`) | none | S |
| G-M12-20 | users | "Invite User" dialog: email, role (UI list), preferred language, "send welcome email" → fake 1.5 s | `POST /api/invitations` `CreateInvitationRequest {email, roleId, fullName?, branchId?}` → 201 `InvitationResponse {invitationId, status, expiresAt …}` (the e-mail is always sent) | RESHAPE | Fields: email, full name, role (from `/api/roles`), depot (optional `branchId` = role at one depot); drop "preferred language" and "send welcome email" | Optional: `locale` on the invitation | S |
| G-M12-21 | users | (missing) pending invitations | `GET /api/invitations` paged (`status` PENDING / ACCEPTED / REVOKED / EXPIRED); `POST /api/invitations/{invitationId}/resend`; `DELETE /api/invitations/{invitationId}` | EXISTS | Add an "Invitations" tab: list, Resend, Revoke | none | S |
| G-M12-22 | users | Row menu "View Profile" / "Edit User" | `GET /api/users/{userId}` → `UserResponse {…, branches[], roles[] {userRoleId, roleId, roleCode, branchId, branchCode}}`; `PUT /api/users/{userId}` `UpdateUserRequest`; `PUT /api/users/{userId}/branches` `{branchIds[]}`; `POST /api/users/{userId}/roles` `{roleId, branchId?}`; `DELETE /api/users/{userId}/roles/{userRoleId}`; `PUT /api/users/{userId}/user-name` | EXISTS | One user drawer: profile fields, depots, role assignments (tenant-wide or per depot), user name | `UpdateUserRequest` has no `rowVersion` (last write wins) — add it if two admins may edit at once | M |
| G-M12-23 | users | "Reset Password" | `POST /api/users/{userId}/password` `ResetUserPasswordRequest {newPassword?, confirmPassword?}` — typed, or a generated one **shown once**; clears lockout, signs the user out; 6–18 characters | RESHAPE | Dialog: "type a password" or "generate"; show the generated password once with Copy | Document the success response (none today, G-M00-34) | S |
| G-M12-24 | users | "Deactivate User" / "Activate User" | `POST /api/users/{userId}/disable` / `POST /api/users/{userId}/enable` → `UserResponse` | EXISTS | Call them; toggle by `status` | none | S |
| G-M12-25 | users | "Delete User" | `DELETE /api/users/{userId}` → 204 (soft delete; e-mail reusable) | EXISTS | Confirm, then call | none | S |
| G-M12-26 | users | (missing) unlock a locked user | `POST /api/users/{userId}/unlock` | EXISTS | Show "Unlock" when `isLocked` | none | S |
| G-M12-27 | users | Pager "Showing 1–N of M" (disabled Prev / Next) | `PagedResultOfUserSummary.page`, `totalCount`, `hasMore` | EXISTS | Wire the pager | none | S |

## `/settings/company`

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size S/M/L |
|---|---|---|---|---|---|---|---|
| G-M12-28 | company | Company logo upload | No logo on `CompanyResponse`, no upload route | MISSING | Hide until it exists | Logo on the company (master data) + upload route, if documents should carry it | M |
| G-M12-29 | company | Company name, Tax ID + Save | `GET /api/master/company?branchId=` → `CompanyResponse {companyCode, nameEn, nameLocal, shortName, taxId, taxBranchCode, defaultCurrency, countryCode}` — read only, no PUT | RESHAPE | Show read-only (name EN / local, short name, tax id + tax branch, country, currency); editing is master-data administration, outside M&R | Only if M&R must edit it: `PUT /api/master/company/{companyId}` | S |
| G-M12-30 | company | Address, city, province, postal code, phone, email | Not on `CompanyResponse`; the branch has `addressLine1/2`, `city`, `countryCode` (`BranchResponse`) | MISSING | Show the depot's address from `GET /api/branches/{branchId}`; drop province / postal / phone / e-mail until the company carries them | Address + contact fields on `CompanyResponse` (needed anyway for estimate / invoice headers) | M |
| G-M12-31 | company | Default language / currency / timezone "for new users and operations" | Per depot: `GET /setup/depot-profiles` → `DepotProfileDto {branchId, branchCode, yardSource, billingMode, timeZoneId, countryCode, currencyCode, documentLanguage, dimensionUnit, isActive, rowVersion}`; `PUT /setup/depot-profiles/{branchId}` `SaveDepotProfileRequest` | RESHAPE | Replace with a "Depot profiles" table (one row per depot): time zone, currency, document language, dimension unit, yard source, billing mode; edit sends `rowVersion` | `SaveDepotProfileRequest` lacks `chargeExportConnectorId` (DTO has it; TODO_BACKEND line 30) | M |

## `/settings` (Configuration)

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size S/M/L |
|---|---|---|---|---|---|---|---|
| G-M12-32 | configuration | "Pricing Configuration": survey prices (pre-cleaning 150, post-repair 150, periodic 200), cleaning prices (standard 350, food grade 850, deep 550) + Save | Prices come from the Revenue container-repair tariff (area 11: `/api/revenue/container-repair-tariffs`); the charge codes from Repair settings `CLEANING_CHARGE_CODE`, `PTI_CHARGE_CODE`, `REPAIR_CHARGE_CODE` | UI-ONLY | Drop the card; link to the tariff screens | none | S |
| G-M12-33 | configuration | (missing) the Repair settings | `GET /setup/catalogue` → `SetupCatalogueResponse {series[], settings[] {settingCode, valueType, defaultValue, min, max, allowedValues, tenantOnly}, approvalDocumentTypes[], permissions[]}`; `GET /setup/settings/effective?branchId=` → `EffectiveSetting {settingCode, valueType, value, source BRANCH/TENANT/DEFAULT, description}`; `PUT /setup/settings/{settingCode}` `SaveSettingRequest {branchId, value, rowVersion?}`; `DELETE /setup/settings/{repairSettingId}?rowVersion=` (branch override back to tenant) | EXISTS | "Settings" tab: catalogue rows with the effective value and its source per depot; edit tenant-wide or as a depot override (input type from `valueType` / `allowedValues` / min / max; `tenantOnly` hides the depot option); "Reset to tenant" deletes the override | `PUT /setup/settings/{settingCode}` documents no success response (G-M00-34) | M |
| G-M12-34 | configuration | (missing) number series | `GET /setup/number-series` → `NumberSeriesDto {seriesCode, prefix, separator, includeBranchCode, countPerBranch, datePartFormat, resetPeriod, numberLength, startNumber, isGapFreeRequired, isActive, example, hasIssuedNumbers, rowVersion}`; `POST` `CreateNumberSeriesRequest`; `PUT /{numberSeriesId}` `UpdateNumberSeriesRequest`; `DELETE` (unused branch override only); `POST /setup/initialize` (writes defaults, safe to repeat) | EXISTS | "Number series" tab: one row per `seriesCode` (REPAIR_CASE, REPAIR_EOR, REPAIR_WO, REPAIR_SUR …) with `example`; lock reset period / per-branch counting when `hasIssuedNumbers`; "Initialise defaults" button | none | M |
| G-M12-35 | configuration | (missing) approval policies | `GET /setup/approval-policies?documentType=` → `ApprovalPolicyDto {documentType, branchId, approvalLevel, minAmount, currencyCode, requiredPermission, description, isActive, rowVersion}`; `POST` / `PUT /{approvalPolicyId}` / `DELETE ?rowVersion=`; document types and permissions from `/setup/catalogue` | EXISTS | "Approvals" tab: steps per document type (estimate, PO, stock document, vendor bill …), level, minimum amount + currency, permission, depot scope | none | M |
| G-M12-36 | configuration | (missing) labour cost rates | `GET /setup/labor-cost-rates?tradeCode=&branchId=&asOf=` → `LaborCostRateDto {tradeCode, branchId, costPerHour, otCostPerHour, currencyCode, effectiveFrom, effectiveTo, remarks, rowVersion}`; `POST` (new rate from a date, previous ends the day before); `PUT` (amounts / remarks / end date); `DELETE` (latest only) | EXISTS | "Labour cost" tab: rates per trade and depot with history; "New rate from …" | none | S |
| G-M12-37 | configuration | "Security Settings": password policy, two-factor authentication, session timeout (buttons do nothing) | Identity rules are fixed in code (office passwords 6–18 characters; lockout; refresh-token session); no 2FA, no tenant session setting | UI-ONLY | Drop the card (or show the rules read-only) | 2FA / session policy would be Identity work — owner decides | S (drop) / L (build) |
| G-M12-38 | configuration | "Master Data" buttons: Customers, Tank Types, Damage Codes, Cleaning Types, Part Categories, Suppliers (do nothing) | Platform `GET /api/master/parties`, `/api/master/equipment-types`, `/api/master/damage-codes` + `/api/master/repair-codes`, `/api/master/code-lists/{categoryCode}` (`CLEANING_TYPE`, material categories), `/api/master/suppliers`; Repair `/standards/*` (vocabulary, location-components, component-repairs, IICL thresholds, checklists, container models) | RESHAPE | Owner decides where master data is kept: link out to the master-data admin app, or build M&R pages for the Repair standards (`/standards/*`) only **Owner 2026-11-30: shared masters in the master-data admin; only /standards here.** | none | S (links) / L (pages) |
| G-M12-39 | configuration | "Email Templates": quote, invoice, completion certificate — Edit | No template API (estimate PDF / e-mail by the owner's channel; certificates are generated PDFs) | PHASE2 | Drop the card | Notification templates per event, if wanted | L |

## `/settings/integrations`

| Id | Page | What the UI shows / does | API today (route · field) | Verdict | What the page should do | Backend change if any | Size S/M/L |
|---|---|---|---|---|---|---|---|
| G-M12-40 | integrations | "Live API Key" `sk_live_gecko_…` with show / copy / regenerate | No tenant API key. System clients: `GET /integration/api-clients` → `ApiClientDto {clientName, identityClientId, scopes[], allowedBranchIds, rateLimitPerMinute, status, expiresAt, rowVersion}`; `POST` / `PUT /{apiClientId}` / `DELETE ?rowVersion=`. The secret lives in Identity; nothing issues or shows one | RESHAPE | Replace the key box with an "API clients" table (name, client id, scopes, depots, rate limit, status, expiry) + add / edit / remove; never show a secret | Issuing the client secret (Identity client-credentials) is part of the plug-in kit (P11) — owner decides | M |
| G-M12-41 | integrations | "Third-Party Integrations" from seed (INTTRA EDI, BIC registry, SendGrid e-mail, Bangkok Bank feed, CMA CGM eBL, Beacon lessor portal) with Connected / Error / Not connected and Connect / Configure | `GET /integration/connectors` → `ConnectorDto {connectorCode, name, connectorKind, direction, environment, endpointUrl, authKind, credentialRef, scheduleCron, status, activatedAt, health {healthStatus, lastSuccessAt, lastFailureAt, lastErrorText, consecutiveFailures}, rowVersion}`; kinds from `GET /integration/catalogue` | RESHAPE | List connectors with `status` (DRAFT / ACTIVE / PAUSED / DISABLED) and a health badge from `health.healthStatus` + last error; "Configure" → the connector form. Drop the seed vendors: e-mail is the Notification provider (G-M12-08), EDI is its own module (estimates hand off to it), bank feeds are not M&R | none | S |
| G-M12-42 | integrations | "Connect" / "Configure" buttons | `POST /integration/connectors` `SaveConnectorRequest` (DRAFT) / `PUT /{connectorId}` (rowVersion, code fixed); `POST /{connectorId}/activate`, `/pause`, `/disable` `StatusChangeRequest {rowVersion, reason?}` | EXISTS | Connector form (kind, direction, environment, endpoint, auth kind + `credentialRef`, schedule, event types) and Activate / Pause / Disable actions (reason on disable) | none | M |
| G-M12-43 | integrations | "Webhooks": URL, event pills, Active, Edit / Delete, Add Webhook (2 hard-coded) | `GET /integration/webhooks` → `WebhookSubscriptionDto {name, endpointUrl, secretRef, eventTypes[], apiVersion, status, disabledReason, rowVersion}`; `POST` / `PUT /{webhookId}` `SaveWebhookRequest {name, endpointUrl, secretRef, eventTypes[], branchId?, apiVersion}`; `DELETE /{webhookId}?rowVersion=`; `POST /{webhookId}/status/{status}` (ACTIVE / PAUSED / DISABLED, reason to disable); events from `catalogue.outboundEvents` | EXISTS | Wire list / add / edit / delete; status from the API (+ Pause / Disable); event picker from the catalogue; https only; `secretRef` is a reference, not the secret | none | S |
| G-M12-44 | integrations | (missing) delivery log of webhooks / connectors | `GET /integration/outbound?status=&connectorId=&webhookSubscriptionId=` → `OutboundEventDto {eventType, aggregateRef, containerNo, status, attemptCount, nextAttemptAt, sentAt, lastError}`; `POST /outbound/{id}/retry`, `/cancel` | EXISTS | "Deliveries" tab per webhook / connector with Retry / Cancel (see "API with no screen") | none | M |
| G-M12-45 | integrations | "API Documentation — View Docs" (does nothing) | OpenAPI at the hosts' `/openapi` / Swagger (exported in `openapi/repair-api.json`) | UI-ONLY | Link to the published API docs, or drop | none | S |

## API with no screen
- Repair setup: `GET /setup/catalogue`, `POST /setup/initialize`, `GET /setup/settings`, `GET /setup/settings/effective`, `PUT /setup/settings/{settingCode}`,
  `DELETE /setup/settings/{repairSettingId}`; number series (GET / POST / PUT / DELETE); approval policies (GET / POST / PUT / DELETE);
  labour cost rates (GET / POST / PUT / DELETE); depot profiles (`GET /setup/depot-profiles`, `PUT /setup/depot-profiles/{branchId}`) —
  proposed as tabs of `/settings` (G-M12-31, -33 … -36).
- Repair client depots (contractor mode): `GET/POST /setup/client-depots`, `GET/PUT /setup/client-depots/{clientDepotId}`, `…/activate`,
  `/suspend`, `/resume`, `/end`, `GET …/{clientDepotId}/audit`; and the e-mail work-request hand-over `POST /integration/email-intake` (system route).
- Repair integration: code maps (`GET/POST /integration/code-maps`, `PUT/DELETE /integration/code-maps/{codeMapId}`); inbound queue
  (`GET /integration/inbound`, `GET /integration/inbound/{inboundEventId}`, `…/retry`, `…/ignore` — the exception queue); outbound queue
  (`GET /integration/outbound`, `…/retry`, `…/cancel`); `POST /integration/inbound/{connectorCode}` (machine route, no screen needed);
  connector one-by-id `GET /integration/connectors/{connectorId}`; `GET /integration/catalogue` (feeds the forms).
- Repair report `CONNECTOR_SLA` (connector health) — fits the Integrations page.
- Platform roles: `GET /api/roles`, `POST /api/roles`, `GET/PUT/DELETE /api/roles/{roleId}`, `PUT /api/roles/{roleId}/permissions`,
  `GET /api/permissions` — no roles page (custom roles with `repair.*` permissions).
- Platform invitations: `GET /api/invitations`, `…/resend`, `DELETE …` (G-M12-21).
- Platform users: `POST /api/users/{userId}/unlock`, `PUT /api/users/{userId}/user-name`, `PUT /api/users/{userId}/branches`,
  `POST /api/users/{userId}/roles`, `DELETE /api/users/{userId}/roles/{userRoleId}`.
- Platform notification providers: `GET /api/notification/providers/catalog`, `GET /api/notification/providers`,
  `PUT /api/notification/providers/{channel}`, `POST /api/notification/providers/{channel}/test` (G-M12-08).
- Platform tenant settings `GET/PUT /api/master/settings` (`owningModule` filter) — Repair keeps its own in `/setup/settings`; no screen needed.

## Ask the owner
1. **Self-service profile** (G-M12-03, -09, -10): add `GET/PUT /auth/me/profile` so users edit their own name, phone, language and time zone?
2. **Personal notifications** (G-M12-07): build per-user subscriptions + the Repair events, or hide the page for go-live?
3. **Company page** (G-M12-28 … -30): read-only in M&R, or M&R edits the company (logo, address, contacts) — needed on estimate / invoice PDFs?
4. **Security card** (G-M12-37): drop, or plan 2FA / session policy in Identity?
5. **Master data links** (G-M12-38): where do M&R users maintain customers, damage / repair codes, cleaning types, suppliers — the master-data
   admin app, or M&R pages (at least the Repair standards `/standards/*`)?
6. **Email templates** (G-M12-39): needed?
7. **API keys** (G-M12-40): may a tenant admin issue client secrets for system API clients from this page (P11 plug-in kit)?
8. **Roles page**: add a roles & permissions screen (custom roles with `repair.*` permissions), or only assign the seeded REPAIR_* roles?
9. **Client depots** (contractor mode): which screen — Settings tab or its own page?
