-- ============================================================
-- GECKO TOS — REPAIR SUMMARY PER CONTAINER (C9, shared batch 8, 2026-12-11)
-- Script: 44_container_repair_summary.sql   (REPAIR_RUN 074; drafted as 082)
--
-- yard.container_repair_summary: one row per box, the latest state of its repair as Gecko Repair reports it through
-- ITosRepairSummary (Gecko.Tos.Contracts, in-process in the Repair host, as ITosRepairOutcome): case, estimate (no, status,
-- total, currency), work order status, tasks done / total, expected ready time. A report older than the row is ignored.
-- The TOS yard screen reads it on its own route (GET /api/tos/yard/repair-summaries), so the live yard list is not touched.
--
-- Additive: one new table, RLS predicates ADDED to the policy (never dropped). Idempotent. Without it TOS answers an
-- empty list and a report from Repair is not kept (the code checks for the table).
-- ============================================================

USE gecko_tos;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

IF OBJECT_ID('yard.container_repair_summary') IS NULL
    CREATE TABLE yard.container_repair_summary (
        tenant_id           UNIQUEIDENTIFIER    NOT NULL,
        container_no        VARCHAR(15)         NOT NULL,
        repair_status       VARCHAR(20)         NOT NULL,   -- OPEN (a repair case is open) or CLOSED (the last one closed)
        case_no             VARCHAR(30)         NULL,
        estimate_no         VARCHAR(30)         NULL,
        estimate_status     VARCHAR(20)         NULL,
        estimate_total      DECIMAL(18,2)       NULL,
        currency_code       CHAR(3)             NULL,
        work_order_status   VARCHAR(20)         NULL,
        tasks_done          INT                 NULL,
        tasks_total         INT                 NULL,
        expected_ready_at   DATETIMEOFFSET(7)   NULL,
        as_of               DATETIMEOFFSET(7)   NOT NULL,   -- when Repair's state was this (a later row wins)
        updated_at          DATETIMEOFFSET(7)   NOT NULL CONSTRAINT df_container_repair_summary__updated_at DEFAULT (SYSUTCDATETIME() AT TIME ZONE 'UTC'),
        CONSTRAINT pk_container_repair_summary PRIMARY KEY (tenant_id, container_no),
        CONSTRAINT ck_container_repair_summary__status CHECK (repair_status IN ('OPEN', 'CLOSED')),
        CONSTRAINT ck_container_repair_summary__tasks CHECK (tasks_done IS NULL OR tasks_total IS NULL OR (tasks_done >= 0 AND tasks_done <= tasks_total))
    );
GO

-- RLS: predicates are ADDED, the policy is never dropped.
IF NOT EXISTS (SELECT 1 FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('yard.container_repair_summary'))
    EXEC sp_executesql N'ALTER SECURITY POLICY dbo.tenant_isolation_policy
        ADD FILTER PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON yard.container_repair_summary,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON yard.container_repair_summary AFTER INSERT,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON yard.container_repair_summary AFTER UPDATE;';
GO

IF (SELECT COUNT(*) FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('yard.container_repair_summary')) <> 3
    THROW 50440, '44_container_repair_summary: the RLS predicates are not complete.', 1;
GO

IF OBJECT_ID('dbo.usp_record_script') IS NOT NULL
    EXEC dbo.usp_record_script '44_container_repair_summary.sql', N'C9: yard.container_repair_summary (Repair state per box for the yard screen, written by Repair through ITosRepairSummary; RLS)';
GO

PRINT '>> 44_container_repair_summary.sql completed.';
GO
