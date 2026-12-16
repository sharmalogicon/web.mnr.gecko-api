-- ============================================================
-- GECKO REPAIR — A DEPOT'S OWN LABELS FOR REPORT COLUMNS AND DOCUMENT CAPTIONS (B17, batch 8, owner 2026-12-05)   DRAFT, run number 069
-- Database: gecko_repair. Additive: one new table, its indexes and its RLS predicates (ADDED to the policy, never dropped). Re-runnable.
--
-- English stays the default. A tenant (branch_id NULL) or one depot (branch_id) may set its own text (Thai or other) for a label key:
--   report.<REPORT_CODE>.<columnKey>   a report column (GET /api/repair/reports/... columns)
--   doc.<DOCUMENT>.<caption>           a caption on a Repair PDF (survey, estimate, cleaning, PTI, incident, modification, purchase order)
-- The depot's row wins over the tenant's; a missing key = the English text. Removing a label = deleted_at (soft delete; DELETE is denied).
-- System-versioned (history.config_repair_label, FILTER predicate of its own), as every config table.
-- ============================================================
IF DB_NAME() <> N'gecko_repair'
BEGIN
    RAISERROR('Wrong database: connect to gecko_repair and run again. Nothing was changed.', 16, 1);
    SET NOEXEC ON;
END
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID('config.repair_label', 'U') IS NULL
BEGIN
    CREATE TABLE config.repair_label
    (
        repair_label_id UNIQUEIDENTIFIER NOT NULL CONSTRAINT df_repair_label__id DEFAULT (NEWSEQUENTIALID()),
        tenant_id       UNIQUEIDENTIFIER NOT NULL,
        branch_id       UNIQUEIDENTIFIER NULL,
        label_key       VARCHAR(120)     NOT NULL,
        label_text      NVARCHAR(200)    NOT NULL,
        created_at      DATETIMEOFFSET   NOT NULL CONSTRAINT df_repair_label__created_at DEFAULT (SYSUTCDATETIME() AT TIME ZONE 'UTC'),
        created_by      UNIQUEIDENTIFIER NULL,
        updated_at      DATETIMEOFFSET   NOT NULL CONSTRAINT df_repair_label__updated_at DEFAULT (SYSUTCDATETIME() AT TIME ZONE 'UTC'),
        updated_by      UNIQUEIDENTIFIER NULL,
        deleted_at      DATETIMEOFFSET   NULL,
        deleted_by      UNIQUEIDENTIFIER NULL,
        row_version     ROWVERSION       NOT NULL,
        CONSTRAINT pk_repair_label PRIMARY KEY CLUSTERED (repair_label_id),
        CONSTRAINT ck_repair_label__key CHECK (label_key NOT LIKE '%[^A-Za-z0-9_.-]%' AND (label_key LIKE 'report.%' OR label_key LIKE 'doc.%')),
        CONSTRAINT ck_repair_label__text CHECK (LEN(label_text) > 0)
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'uq_repair_label__tenant' AND object_id = OBJECT_ID('config.repair_label'))
    CREATE UNIQUE NONCLUSTERED INDEX uq_repair_label__tenant ON config.repair_label (tenant_id, label_key) WHERE branch_id IS NULL AND deleted_at IS NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'uq_repair_label__branch' AND object_id = OBJECT_ID('config.repair_label'))
    CREATE UNIQUE NONCLUSTERED INDEX uq_repair_label__branch ON config.repair_label (tenant_id, branch_id, label_key) WHERE branch_id IS NOT NULL AND deleted_at IS NULL;
GO

-- System-versioned like every config table (dbo.usp_enable_temporal: HIDDEN period columns, history.config_repair_label). Idempotent:
-- the table made by the first draft run (5 Dec, not versioned) is switched on here.
EXEC dbo.usp_enable_temporal @schema = 'config', @table = 'repair_label';
GO

-- RLS: predicates are ADDED, the policy is never dropped.
IF NOT EXISTS (SELECT 1 FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('config.repair_label'))
    EXEC (N'ALTER SECURITY POLICY dbo.tenant_isolation_policy
        ADD FILTER PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON config.repair_label,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON config.repair_label AFTER INSERT,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON config.repair_label AFTER UPDATE;');   -- EXEC: compiled only when needed (a second run)
GO

-- SQL Server does not extend a table's policy to its history table: a FILTER of its own (BLOCK is not allowed there).
IF NOT EXISTS (SELECT 1 FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('history.config_repair_label'))
    EXEC (N'ALTER SECURITY POLICY dbo.tenant_isolation_policy
        ADD FILTER PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON history.config_repair_label;');
GO

IF (SELECT COUNT(*) FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('config.repair_label')) <> 3
    THROW 50301, '30_labels: the RLS predicates are not complete.', 1;
IF (SELECT temporal_type FROM sys.tables WHERE object_id = OBJECT_ID('config.repair_label')) <> 2
   OR NOT EXISTS (SELECT 1 FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('history.config_repair_label'))
    THROW 50302, '30_labels: the table is not system-versioned, or its history table has no FILTER.', 1;
PRINT '>> gecko_repair 30_labels completed.';
GO
