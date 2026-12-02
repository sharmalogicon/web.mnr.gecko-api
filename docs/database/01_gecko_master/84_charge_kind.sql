-- ============================================================
-- GECKO MASTER DATA — CHARGE KIND ON A CHARGE CODE (shared batch 6 item 7, owner 2026-12-02, option A)
-- Script: 84_charge_kind.sql   (after 83_repair_charge_codes.sql)
-- Owner:  S05 Commercial & Rating
--
-- commercial.charge_code.charge_kind: optional, what a code is for, so code can find a charge without a typed code (never hard-code a
-- code: charges-by-kind rule). Repair: when PTI_CHARGE_CODE / CALLOUT_CHARGE_CODE / SURVEY_CHARGE_CODE is empty it bills with the
-- tenant's one ACTIVE code of kind PTI / EMERGENCY_CALLOUT / SURVEY.
--   Kinds: PTI, EMERGENCY_CALLOUT, SURVEY, CLEANING, REPAIR, DISCOUNT.
--
-- Additive: one NULLABLE column + its CHECK; every existing row stays NULL (no kind = as today). No data is tagged here: tagging is a
-- per-tenant decision (PUT /api/master/charge-codes/{code}/kind). The table is system-versioned: SQL Server adds the column to its
-- history table too. EF does not map the column (the API reads it only when this script has run), so the live API works before and after.
-- Idempotent.
-- ============================================================

USE gecko_master;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;
GO

IF COL_LENGTH('commercial.charge_code', 'charge_kind') IS NULL
    ALTER TABLE commercial.charge_code ADD charge_kind VARCHAR(30) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_charge_code__kind' AND parent_object_id = OBJECT_ID('commercial.charge_code'))
    EXEC (N'ALTER TABLE commercial.charge_code WITH CHECK ADD CONSTRAINT ck_charge_code__kind
        CHECK (charge_kind IS NULL OR charge_kind IN (''PTI'', ''EMERGENCY_CALLOUT'', ''SURVEY'', ''CLEANING'', ''REPAIR'', ''DISCOUNT''));');
GO

-- the lookup by kind: the tenant's active codes of one kind
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_charge_code__kind' AND object_id = OBJECT_ID('commercial.charge_code'))
    EXEC (N'CREATE NONCLUSTERED INDEX ix_charge_code__kind ON commercial.charge_code (tenant_id, charge_kind) INCLUDE (charge_code, is_active)
        WHERE charge_kind IS NOT NULL AND deleted_at IS NULL;');
GO

IF COL_LENGTH('commercial.charge_code', 'charge_kind') IS NULL
    THROW 50840, '84_charge_kind: the column is missing.', 1;
IF OBJECT_ID('dbo.usp_record_script') IS NOT NULL
    EXEC dbo.usp_record_script '84_charge_kind.sql', N'Shared batch 6 item 7: commercial.charge_code.charge_kind (nullable, CHECK PTI / EMERGENCY_CALLOUT / SURVEY / CLEANING / REPAIR / DISCOUNT); no row tagged.';
PRINT '>> 84_charge_kind.sql completed.';
GO
