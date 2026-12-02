-- ============================================================
-- GECKO REPAIR — MATERIAL DESCRIPTION (#32, batch 7, 2026-12-02)   DRAFT for the main session (run number 063)
-- Database: gecko_repair. Schema only, additive; no data change. Re-runnable: a second run changes nothing.
--
-- A material (part.material) gets an optional longer description beside its name (the parts screen shows and edits it):
--   * part.material.description NVARCHAR(1000) NULL (a system-versioned table's history table follows by itself).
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

IF COL_LENGTH(N'part.material', N'description') IS NULL
BEGIN
    ALTER TABLE part.material ADD description NVARCHAR(1000) NULL;
    PRINT 'part.material.description added.';
END
ELSE
    PRINT 'part.material.description already there.';
GO
