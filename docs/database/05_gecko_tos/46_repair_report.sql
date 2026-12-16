-- ============================================================
-- GECKO TOS — REPAIR REPORTS TAKEN (R21, 2026-12-02)
-- Script: 46_repair_report.sql (was 43; renumbered 2026-12-16: Azure gecko_tos 43 = skip power charge, 45 = EIR type correction)
--
-- yard.repair_report: one row per "repair completed" report of Gecko Repair that set a box's condition, by Repair's own id (write_back_id).
-- A repeated report gets the first answer and does not set the condition again.
--
-- Additive: one new table, RLS predicates ADDED to the policy; no existing object is touched. Idempotent.
-- Without it TOS takes a report as before (the code checks for the table).
-- ============================================================

USE gecko_tos;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

IF OBJECT_ID('yard.repair_report') IS NULL
    CREATE TABLE yard.repair_report (
        tenant_id           UNIQUEIDENTIFIER    NOT NULL,
        report_id           UNIQUEIDENTIFIER    NOT NULL,   -- gecko_repair write_back.write_back_id
        container_visit_id  UNIQUEIDENTIFIER    NOT NULL,   -- yard.container_visit (the stay whose condition was set)
        container_no        VARCHAR(15)         NOT NULL,   -- as reported
        condition_code      VARCHAR(20)         NOT NULL,
        grade_code          VARCHAR(20)         NULL,
        received_at         DATETIMEOFFSET(7)   NOT NULL,
        answered_at         DATETIMEOFFSET(7)   NULL,       -- null: the condition is set, the hold is not lifted yet (TOS refused it)
        container_hold_id   UNIQUEIDENTIFIER    NULL,       -- part of the answer
        CONSTRAINT pk_repair_report PRIMARY KEY (tenant_id, report_id)
    );
GO

-- RLS: predicates are ADDED, the policy is never dropped.
IF NOT EXISTS (SELECT 1 FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('yard.repair_report'))
    EXEC sp_executesql N'ALTER SECURITY POLICY dbo.tenant_isolation_policy
        ADD FILTER PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON yard.repair_report,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON yard.repair_report AFTER INSERT,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON yard.repair_report AFTER UPDATE;';
GO

DENY DELETE ON yard.repair_report TO gecko_app;
DENY DELETE ON yard.repair_report TO gecko_system;
GO

IF (SELECT COUNT(*) FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('yard.repair_report')) <> 3
    THROW 50430, '46_repair_report: the RLS predicates are not complete.', 1;
PRINT '>> 46_repair_report.sql completed.';
GO
