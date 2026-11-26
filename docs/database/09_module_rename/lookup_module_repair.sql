-- ============================================================
-- GECKO (gecko_tos / gecko_revenue / gecko_trucking) — MODULE CODE MNR BECOMES REPAIR
-- Script: 09_module_rename/lookup_module_repair.sql — run once on EACH of the three
-- databases (REPAIR_RUN 051, 052, 053): their copy of lookup.module, with
-- gecko_identity 62 and gecko_master 81 (owner 2026-11-26). Nothing else in them says MNR.
-- Idempotent.
-- ============================================================

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

IF EXISTS (SELECT 1 FROM lookup.module WHERE module_code = 'MNR')
BEGIN
    IF EXISTS (SELECT 1 FROM lookup.module WHERE module_code = 'REPAIR')
        DELETE FROM lookup.module WHERE module_code = 'MNR';
    ELSE
        UPDATE lookup.module SET module_code = 'REPAIR' WHERE module_code = 'MNR';
END
UPDATE lookup.module SET context_code = 'REPAIR' WHERE context_code = 'MNR';

IF EXISTS (SELECT 1 FROM lookup.module WHERE module_code = 'MNR' OR context_code = 'MNR')
    THROW 50696, 'MNR is still in lookup.module.', 1;
GO
