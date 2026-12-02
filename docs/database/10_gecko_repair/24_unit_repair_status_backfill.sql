-- ============================================================
-- GECKO REPAIR — UNIT REPAIR STATUS BACKFILL (A5, batch 5, 2026-12-02)   DRAFT for the main session
-- Database: gecko_repair. Data only, no schema change. Re-runnable: a second run changes 0 rows.
--
-- unit.unit_profile.repair_status / open_repair_case_id are the projection of the box's open case. Until batch 5 no code wrote
-- them (always NONE / NULL); from batch 5 the case flow keeps them (RepairCases.UnitProjectionAsync). This sets the rows that
-- exist to what that code would write:
--   * the latest-opened case of the container that is open (closed_at NULL) and not COMPLETED gives the status and the case id:
--       CLEANING case -> IN_CLEANING, PTI case -> IN_PTI, otherwise OPEN -> AWAITING_SURVEY, ESTIMATING -> AWAITING_ESTIMATE,
--       AWAITING_APPROVAL -> AWAITING_APPROVAL, APPROVED -> AWAITING_REPAIR, IN_REPAIR -> IN_REPAIR;
--   * else COMPLETED (no case id, ck_unit_profile__open_case) when a COMPLETED case is not closed yet;
--   * else NONE (no case id).
-- Only rows whose value differs are updated (updated_at is stamped). Every tenant: the session runs as the system context
-- (RLS lets the admin see all tenants' rows only then). No delete.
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
BEGIN TRANSACTION;
EXEC sp_set_session_context @key = N'IsSystemContext', @value = 1;

;WITH current_case AS (
    SELECT u.unit_profile_id,
           c.repair_case_id,
           CASE
               WHEN c.repair_case_id IS NULL THEN NULL
               WHEN c.case_kind = 'CLEANING' THEN 'IN_CLEANING'
               WHEN c.case_kind = 'PTI' THEN 'IN_PTI'
               WHEN c.status = 'OPEN' THEN 'AWAITING_SURVEY'
               WHEN c.status = 'ESTIMATING' THEN 'AWAITING_ESTIMATE'
               WHEN c.status = 'AWAITING_APPROVAL' THEN 'AWAITING_APPROVAL'
               WHEN c.status = 'APPROVED' THEN 'AWAITING_REPAIR'
               WHEN c.status = 'IN_REPAIR' THEN 'IN_REPAIR'
           END AS case_status
    FROM unit.unit_profile u
    OUTER APPLY (
        SELECT TOP (1) rc.repair_case_id, rc.case_kind, rc.status
        FROM mcase.repair_case rc
        WHERE rc.tenant_id = u.tenant_id AND rc.container_id = u.container_id
          AND rc.deleted_at IS NULL AND rc.closed_at IS NULL AND rc.status <> 'COMPLETED'
        ORDER BY rc.opened_at DESC, rc.repair_case_id DESC
    ) c
    WHERE u.deleted_at IS NULL
),
wanted AS (
    SELECT cc.unit_profile_id,
           CASE
               WHEN cc.case_status IS NOT NULL THEN cc.case_status
               WHEN EXISTS (SELECT 1 FROM mcase.repair_case rc
                            WHERE rc.tenant_id = u.tenant_id AND rc.container_id = u.container_id
                              AND rc.deleted_at IS NULL AND rc.closed_at IS NULL AND rc.status = 'COMPLETED') THEN 'COMPLETED'
               ELSE 'NONE'
           END AS repair_status,
           CASE WHEN cc.case_status IS NOT NULL THEN cc.repair_case_id END AS open_repair_case_id
    FROM current_case cc
    JOIN unit.unit_profile u ON u.unit_profile_id = cc.unit_profile_id
)
UPDATE u
SET u.repair_status = w.repair_status,
    u.open_repair_case_id = w.open_repair_case_id,
    u.updated_at = SYSUTCDATETIME() AT TIME ZONE 'UTC'
FROM unit.unit_profile u
JOIN wanted w ON w.unit_profile_id = u.unit_profile_id
WHERE u.repair_status <> w.repair_status
   OR ISNULL(u.open_repair_case_id, '00000000-0000-0000-0000-000000000000') <> ISNULL(w.open_repair_case_id, '00000000-0000-0000-0000-000000000000');

PRINT CONCAT('unit_profile rows set: ', @@ROWCOUNT);

EXEC sp_set_session_context @key = N'IsSystemContext', @value = 0;
COMMIT TRANSACTION;
GO
SET NOEXEC OFF;
GO
