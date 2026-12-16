-- ============================================================
-- GECKO IDENTITY - TARIFF RIGHTS FOR THE M&R (REPAIR) ROLES
-- Script: 74_repair_tariff_rights.sql
--
-- Owner 2026-12-16 (D8 / B-04, web.mnr docs/UI-integration/FUTURE_PERMISSIONS.md): M&R prices live in Revenue's REPAIR
-- tariff (/api/revenue/tariffs, /api/revenue/container-repair-tariffs, the price check), which need revenue.tariff.*.
-- The REPAIR_* role templates (61_repair_roles_and_plans.sql) had none, so a depot that buys only M&R could not price.
--
--   REPAIR_ESTIMATOR    revenue.tariff.view, revenue.tariff.manage           (keeps the depot's rates)
--   REPAIR_MANAGER      revenue.tariff.view, revenue.tariff.manage, .approve (approves a tariff version)
--   REPAIR_SUPERVISOR   revenue.tariff.view                                   (reads prices, price check)
--
-- docs/roles/RIGHTS_SCRIPTS_RULE.md: roles a tenant has customised are left alone (their admin ticks the new right);
-- REVENUE is a shared module, so every tenant with these roles is seeded. A grant that was revoked is not given back on a
-- re-run (only roles missing it AND not customised get it). Users get the rights at their next sign-in or token refresh.
-- Idempotent and self-recording. Run before or after the API publish (the API needs no change for these rights).
-- ============================================================

USE gecko_identity;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

SET NOCOUNT ON;
GO

EXEC sp_set_session_context @key = N'IsSystemContext', @value = 1;
GO

IF NOT EXISTS (SELECT 1 FROM iam.permission WHERE permission_code IN ('revenue.tariff.view', 'revenue.tariff.manage', 'revenue.tariff.approve')
               HAVING COUNT(*) = 3)
    THROW 50074, 'revenue.tariff.view / manage / approve are missing from iam.permission: run the Revenue permission scripts first.', 1;
GO

MERGE iam.role_template_permission AS t
USING (SELECT v.role_code, v.permission_code FROM (VALUES
    ('REPAIR_ESTIMATOR',  'revenue.tariff.view'),
    ('REPAIR_ESTIMATOR',  'revenue.tariff.manage'),
    ('REPAIR_MANAGER',    'revenue.tariff.view'),
    ('REPAIR_MANAGER',    'revenue.tariff.manage'),
    ('REPAIR_MANAGER',    'revenue.tariff.approve'),
    ('REPAIR_SUPERVISOR', 'revenue.tariff.view')
) AS v (role_code, permission_code) JOIN iam.role_template rt ON rt.role_code = v.role_code) AS s
   ON t.role_code = s.role_code AND t.permission_code = s.permission_code
WHEN NOT MATCHED BY TARGET THEN INSERT (role_code, permission_code) VALUES (s.role_code, s.permission_code);
PRINT '>> REPAIR role templates hold their tariff rights.';
GO

-- Dynamic: rights_customised_at exists only since 69.
DECLARE @sql NVARCHAR(MAX) = N'
INSERT INTO iam.role_permission (tenant_id, role_id, permission_code)
SELECT r.tenant_id, r.role_id, t.permission_code
FROM iam.role r
JOIN iam.role_template_permission t ON t.role_code = r.role_code
WHERE r.role_code IN (''REPAIR_ESTIMATOR'', ''REPAIR_MANAGER'', ''REPAIR_SUPERVISOR'')
  AND t.permission_code LIKE ''revenue.tariff.%''
  AND r.deleted_at IS NULL'
  + CASE WHEN COL_LENGTH('iam.role', 'rights_customised_at') IS NOT NULL THEN N'
  AND r.rights_customised_at IS NULL' ELSE N'' END + N'
  AND NOT EXISTS (SELECT 1 FROM iam.role_permission rp WHERE rp.role_id = r.role_id AND rp.permission_code = t.permission_code);
PRINT ''>> backfilled '' + CAST(@@ROWCOUNT AS VARCHAR) + '' tariff right(s) onto REPAIR roles.'';';
EXECUTE AS USER = 'gecko_system_user';   -- Azure: the admin login does not pass the RLS system bypass (as 44 / 72 do)
EXEC sys.sp_executesql @sql;
REVERT;
GO

INSERT INTO dbo.schema_version (script_name, description)
SELECT '74_repair_tariff_rights.sql', N'revenue.tariff.view/manage(/approve) on REPAIR_ESTIMATOR, REPAIR_MANAGER, REPAIR_SUPERVISOR + backfill (D8 / B-04)'
WHERE NOT EXISTS (SELECT 1 FROM dbo.schema_version x WHERE x.script_name = '74_repair_tariff_rights.sql');
GO

EXEC sp_set_session_context @key = N'IsSystemContext', @value = 0;
GO

PRINT '>> 74_repair_tariff_rights.sql completed.';
GO
