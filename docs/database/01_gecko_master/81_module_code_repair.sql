-- ============================================================
-- GECKO MASTER — MODULE CODE MNR BECOMES REPAIR
-- Script: 81_module_code_repair.sql
--
-- Owner 2026-11-26: "rename it to REPAIR" (with gecko_identity 62). In master data
-- MNR was three things, all now REPAIR:
--   1. the module: lookup.module (module + context), charge_code.module_code,
--      code_list_category.owning_module, setting_definition.owning_module
--   2. a hold's release authority (equipment.hold): lifted by the repair side
--   3. a yard type (org.yard): the M&R yard
-- plus the retired BOOKING_TYPE value MNR (inactive since master 29, used by no
-- order type). The CHECKs of 2 and 3 are re-created with REPAIR in place of MNR.
-- Idempotent.
-- ============================================================

USE gecko_master;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

EXEC sp_set_session_context @key = N'IsSystemContext', @value = 1;

-- 1. the module
IF EXISTS (SELECT 1 FROM lookup.module WHERE module_code = 'MNR')
BEGIN
    IF EXISTS (SELECT 1 FROM lookup.module WHERE module_code = 'REPAIR')
        DELETE FROM lookup.module WHERE module_code = 'MNR';
    ELSE
        UPDATE lookup.module SET module_code = 'REPAIR' WHERE module_code = 'MNR';
END
UPDATE lookup.module                SET context_code = 'REPAIR'  WHERE context_code = 'MNR';
UPDATE commercial.charge_code       SET module_code = 'REPAIR'   WHERE module_code = 'MNR';
UPDATE lookup.code_list_category    SET owning_module = 'REPAIR' WHERE owning_module = 'MNR';
UPDATE lookup.setting_definition    SET owning_module = 'REPAIR' WHERE owning_module = 'MNR';
UPDATE v SET code = 'REPAIR'
FROM lookup.code_list_value v
WHERE v.category_code = 'BOOKING_TYPE' AND v.code = 'MNR'
  AND NOT EXISTS (SELECT 1 FROM lookup.code_list_value r WHERE r.category_code = 'BOOKING_TYPE' AND r.code = 'REPAIR');
GO

-- 2. hold release authority
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_hold__authority' AND parent_object_id = OBJECT_ID('equipment.hold'))
    ALTER TABLE equipment.hold DROP CONSTRAINT ck_hold__authority;
GO
EXEC sp_set_session_context @key = N'IsSystemContext', @value = 1;
UPDATE equipment.hold SET release_authority = 'REPAIR' WHERE release_authority = 'MNR';
ALTER TABLE equipment.hold WITH CHECK ADD CONSTRAINT ck_hold__authority
    CHECK (release_authority IN ('SUPERVISOR', 'REPAIR', 'DEPOT_OPERATIONS', 'DEPOT_FINANCE', 'LINE', 'CUSTOMS'));
GO

-- 3. yard type
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_yard__type' AND parent_object_id = OBJECT_ID('org.yard'))
    ALTER TABLE org.yard DROP CONSTRAINT ck_yard__type;
GO
EXEC sp_set_session_context @key = N'IsSystemContext', @value = 1;
UPDATE org.yard SET yard_type = 'REPAIR' WHERE yard_type = 'MNR';
ALTER TABLE org.yard WITH CHECK ADD CONSTRAINT ck_yard__type
    CHECK (yard_type IN ('CY', 'EMPTY', 'EXPORT', 'IMPORT', 'CFS', 'REEFER', 'DG', 'REPAIR', 'MIXED'));
GO

EXEC sp_set_session_context @key = N'IsSystemContext', @value = 1;
IF EXISTS (SELECT 1 FROM lookup.module WHERE module_code = 'MNR' OR context_code = 'MNR')
   OR EXISTS (SELECT 1 FROM commercial.charge_code WHERE module_code = 'MNR')
   OR EXISTS (SELECT 1 FROM lookup.code_list_category WHERE owning_module = 'MNR')
   OR EXISTS (SELECT 1 FROM lookup.setting_definition WHERE owning_module = 'MNR')
   OR EXISTS (SELECT 1 FROM equipment.hold WHERE release_authority = 'MNR')
   OR EXISTS (SELECT 1 FROM org.yard WHERE yard_type = 'MNR')
    THROW 50695, 'MNR is still in use in gecko_master.', 1;
EXEC sp_set_session_context @key = N'IsSystemContext', @value = 0;
GO
