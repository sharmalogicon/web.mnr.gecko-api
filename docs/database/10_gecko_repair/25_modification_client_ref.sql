-- ============================================================
-- GECKO REPAIR — MODIFICATION CLIENT REF (B9, batch 6, 2026-12-02)   DRAFT for the main session (run number 061)
-- Database: gecko_repair. Schema only, additive; no data change. Re-runnable: a second run changes nothing.
--
-- POST /modifications takes an optional clientRef (an offline client's key): sending the same key again returns the
-- modification it made instead of a second one, as cleaning jobs, incidents and attachments already do.
--   * mods.modification.client_ref UNIQUEIDENTIFIER NULL (the history table follows: the table is system-versioned);
--   * uq_modification__client_ref: one live modification per tenant and key (same filter as uq_cleaning_job__client_ref).
-- No RLS change: the table already has its tenant predicates. No delete.
-- ============================================================
IF DB_NAME() <> N'gecko_repair'
BEGIN
    RAISERROR('Wrong database: connect to gecko_repair and run again. Nothing was changed.', 16, 1);
    SET NOEXEC ON;
END
GO
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
GO

IF COL_LENGTH(N'mods.modification', N'client_ref') IS NULL
BEGIN
    ALTER TABLE mods.modification ADD client_ref UNIQUEIDENTIFIER NULL;
    PRINT 'mods.modification.client_ref added.';
END
ELSE
    PRINT 'mods.modification.client_ref already there.';
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'mods.modification') AND name = N'uq_modification__client_ref')
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX uq_modification__client_ref
        ON mods.modification (tenant_id, client_ref)
        WHERE client_ref IS NOT NULL AND deleted_at IS NULL;
    PRINT 'uq_modification__client_ref created.';
END
ELSE
    PRINT 'uq_modification__client_ref already there.';
GO

-- check
SELECT c.name AS column_name, t.name AS type_name, c.is_nullable,
       (SELECT COUNT(*) FROM sys.columns h WHERE h.object_id = OBJECT_ID(N'history.mods_modification') AND h.name = N'client_ref') AS in_history,
       (SELECT COUNT(*) FROM sys.indexes i WHERE i.object_id = OBJECT_ID(N'mods.modification') AND i.name = N'uq_modification__client_ref') AS index_count
FROM sys.columns c JOIN sys.types t ON t.user_type_id = c.user_type_id
WHERE c.object_id = OBJECT_ID(N'mods.modification') AND c.name = N'client_ref';
GO
SET NOEXEC OFF;
GO
