-- ============================================================
-- GECKO IDENTITY — MODULE CODE MNR BECOMES REPAIR
-- Script: 62_module_code_repair.sql
--
-- Owner 2026-11-26: "rename it to REPAIR". Everything of the Repair module was
-- already named repair (permissions repair.*, roles, number series REPAIR_*);
-- the module code was the last MNR (doc 03 decision Q1, now reversed).
--   lookup.module, iam.permission, subscription.plan / entitlement,
--   tenant.onboarding_state / data_placement, iam.api_token   MNR -> REPAIR
--   mnr.repair.approve, mnr.survey.manage (seeded by 07 before Repair existed,
--   used by no code, replaced by repair.estimate.approve / repair.survey.manage):
--   removed with their role and role-template links.
-- Tokens carry the module code (claim "mod"): users of a tenant entitled to the
-- module log in again to get REPAIR.
-- Runs AFTER 60 / 61 (they still say MNR). Idempotent: a second run changes nothing.
-- ============================================================

USE gecko_identity;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

EXEC sp_set_session_context @key = N'IsSystemContext', @value = 1;

DECLARE @now DATETIMEOFFSET(7) = SYSUTCDATETIME() AT TIME ZONE 'UTC';

IF EXISTS (SELECT 1 FROM lookup.module WHERE module_code = 'MNR')
BEGIN
    IF EXISTS (SELECT 1 FROM lookup.module WHERE module_code = 'REPAIR')
        DELETE FROM lookup.module WHERE module_code = 'MNR';
    ELSE
        UPDATE lookup.module SET module_code = 'REPAIR', display_name = N'Repair', updated_at = @now WHERE module_code = 'MNR';
END

UPDATE iam.permission              SET module_code = 'REPAIR' WHERE module_code = 'MNR';
UPDATE subscription.[plan]         SET module_code = 'REPAIR' WHERE module_code = 'MNR';
UPDATE subscription.entitlement    SET module_code = 'REPAIR' WHERE module_code = 'MNR';
UPDATE tenant.onboarding_state     SET module_code = 'REPAIR' WHERE module_code = 'MNR';
UPDATE tenant.data_placement       SET module_code = 'REPAIR' WHERE module_code = 'MNR';
UPDATE iam.api_token               SET module_code = 'REPAIR' WHERE module_code = 'MNR';

DELETE FROM iam.role_permission          WHERE permission_code IN ('mnr.repair.approve', 'mnr.survey.manage');
DELETE FROM iam.role_template_permission WHERE permission_code IN ('mnr.repair.approve', 'mnr.survey.manage');
DELETE FROM iam.permission               WHERE permission_code IN ('mnr.repair.approve', 'mnr.survey.manage');

IF EXISTS (SELECT 1 FROM iam.permission WHERE module_code = 'MNR' OR permission_code LIKE 'mnr.%')
   OR EXISTS (SELECT 1 FROM subscription.[plan] WHERE module_code = 'MNR')
   OR EXISTS (SELECT 1 FROM subscription.entitlement WHERE module_code = 'MNR')
   OR NOT EXISTS (SELECT 1 FROM lookup.module WHERE module_code = 'REPAIR')
    THROW 50520, 'MNR is still in use, or REPAIR is missing from lookup.module.', 1;

DECLARE @permissions INT = (SELECT COUNT(*) FROM iam.permission WHERE module_code = 'REPAIR');
DECLARE @plans INT = (SELECT COUNT(*) FROM subscription.[plan] WHERE module_code = 'REPAIR');
PRINT CONCAT('  REPAIR permissions: ', @permissions, ', plans: ', @plans);

EXEC sp_set_session_context @key = N'IsSystemContext', @value = 0;
GO
