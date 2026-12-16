-- ============================================================
-- GECKO MASTER DATA — CHARGE KIND PRE_COOL (shared batch 8, owner 2026-12-15)
-- Script: 106_charge_kind_pre_cool.sql   (after 105_open_price_vas.sql)
-- Owner:  S05 Commercial & Rating
--
-- Repair C4: when PRE_COOL_CHARGE_CODE is empty, a completed PTI with pre-cooling bills the tenant's one ACTIVE charge code of kind PRE_COOL.
-- Widens ck_charge_code__kind (84_charge_kind.sql) by PRE_COOL. Additive: existing values stay allowed; no row tagged here.
-- Idempotent: the CHECK is rebuilt only when it does not allow PRE_COOL yet.
-- ============================================================

USE gecko_master;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;
GO

IF COL_LENGTH('commercial.charge_code', 'charge_kind') IS NULL
    THROW 51060, '106_charge_kind_pre_cool: run 84_charge_kind.sql first.', 1;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_charge_code__kind' AND parent_object_id = OBJECT_ID('commercial.charge_code')
                                                      AND definition LIKE '%PRE_COOL%')
BEGIN
    BEGIN TRAN;
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_charge_code__kind' AND parent_object_id = OBJECT_ID('commercial.charge_code'))
        ALTER TABLE commercial.charge_code DROP CONSTRAINT ck_charge_code__kind;
    EXEC (N'ALTER TABLE commercial.charge_code WITH CHECK ADD CONSTRAINT ck_charge_code__kind
        CHECK (charge_kind IS NULL OR charge_kind IN (''PTI'', ''EMERGENCY_CALLOUT'', ''SURVEY'', ''CLEANING'', ''REPAIR'', ''DISCOUNT'', ''PRE_COOL''));');
    COMMIT;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_charge_code__kind' AND parent_object_id = OBJECT_ID('commercial.charge_code')
                                                      AND definition LIKE '%PRE_COOL%')
    THROW 51061, '106_charge_kind_pre_cool: the CHECK does not allow PRE_COOL.', 1;
IF OBJECT_ID('dbo.usp_record_script') IS NOT NULL
    EXEC dbo.usp_record_script '106_charge_kind_pre_cool.sql', N'Shared batch 8 (owner 2026-12-15): charge kind PRE_COOL allowed (ck_charge_code__kind widened); no row tagged.';
PRINT '>> 106_charge_kind_pre_cool.sql completed.';
GO
