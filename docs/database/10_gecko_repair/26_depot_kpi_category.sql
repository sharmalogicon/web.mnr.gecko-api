-- ============================================================
-- GECKO REPAIR — DASHBOARD TILES PER EQUIPMENT CATEGORY (#17, batch 7, 2026-12-02)   DRAFT for the main session (run number 062)
-- Database: gecko_repair. Schema only, additive (a new view); no table or data change. Re-runnable (CREATE OR ALTER).
--
-- GET /dashboard/kpis?equipmentCategory=REEFER counts the same tiles as rpt.vw_depot_kpi for one category of box.
-- rpt.vw_depot_kpi_category = the same CTEs grouped by tenant, branch and equipment_category:
--   cases / damaged stock: their own equipment_category; approvals and WIP: the case's; cleaning: the job's;
--   PTI: REEFER (only reefers are pre-tripped); charge lines: their case's (NULL = no case, e.g. a service charge).
-- The cases opened / completed today are counted by the API on each depot's own day (as for vw_depot_kpi).
-- The view has no tenant filter of its own: the base tables' RLS applies through it (as every rpt view).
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
GO

-- ------------------------------------------------------------
-- @view    rpt.vw_depot_kpi_category
-- @purpose rpt.vw_depot_kpi per equipment category (the dashboard's equipment-type filter, #17).
-- @owner   R14 Dashboard, Inquiry & Reports
-- ------------------------------------------------------------
CREATE OR ALTER VIEW rpt.vw_depot_kpi_category
AS
WITH c AS (
    SELECT tenant_id, branch_id, equipment_category,
           SUM(is_open)                                                                         AS open_cases,
           SUM(CASE WHEN case_status IN ('OPEN','ESTIMATING') THEN 1 ELSE 0 END)                AS cases_estimating,
           SUM(CASE WHEN case_status = 'AWAITING_APPROVAL' THEN 1 ELSE 0 END)                   AS cases_awaiting_approval,
           SUM(CASE WHEN case_status = 'APPROVED' THEN 1 ELSE 0 END)                            AS cases_ready_for_repair,
           SUM(CASE WHEN case_status = 'IN_REPAIR' THEN 1 ELSE 0 END)                           AS cases_in_repair,
           SUM(is_open * estimate_sla_breached)                                                 AS open_estimate_sla_breached,
           SUM(is_open * repair_sla_breached)                                                   AS open_repair_sla_breached
    FROM rpt.vw_case_board
    GROUP BY tenant_id, branch_id, equipment_category
),
a AS (
    SELECT g.tenant_id, g.branch_id, rc.equipment_category, COUNT(*) AS estimates_waiting_owner,
           SUM(CASE WHEN g.age_hours >= 72 THEN 1 ELSE 0 END) AS estimates_waiting_owner_3d
    FROM rpt.vw_approval_aging g
    LEFT JOIN mcase.repair_case rc ON rc.tenant_id = g.tenant_id AND rc.repair_case_id = g.repair_case_id
    WHERE g.waiting_on = 'OWNER'
    GROUP BY g.tenant_id, g.branch_id, rc.equipment_category
),
w AS (
    SELECT v.tenant_id, v.branch_id, rc.equipment_category, COUNT(*) AS open_work_orders, SUM(v.is_overdue) AS overdue_work_orders,
           SUM(CASE WHEN v.status = 'AWAITING_QC' THEN 1 ELSE 0 END) AS work_orders_awaiting_qc
    FROM rpt.vw_wip v
    LEFT JOIN mcase.repair_case rc ON rc.tenant_id = v.tenant_id AND rc.repair_case_id = v.repair_case_id
    GROUP BY v.tenant_id, v.branch_id, rc.equipment_category
),
cl AS (
    SELECT tenant_id, branch_id, equipment_category, COUNT(*) AS open_cleaning_jobs
    FROM clean.cleaning_job
    WHERE deleted_at IS NULL AND status IN ('QUEUED','ASSIGNED','STARTED','PAUSED')
    GROUP BY tenant_id, branch_id, equipment_category
),
p AS (
    SELECT tenant_id, branch_id, CAST(N'REEFER' AS NVARCHAR(20)) AS equipment_category, COUNT(*) AS open_pti_jobs
    FROM reefer.pti_job
    WHERE deleted_at IS NULL AND status IN ('REQUESTED','SCHEDULED','IN_PROGRESS','ON_HOLD')
    GROUP BY tenant_id, branch_id
),
ch AS (
    SELECT b.tenant_id, b.branch_id, rc.equipment_category, COUNT(*) AS unreleased_charge_lines,
           SUM(CASE WHEN b.status = 'HELD' THEN 1 ELSE 0 END) AS held_charge_lines
    FROM charge.billable_item b
    LEFT JOIN mcase.repair_case rc ON rc.tenant_id = b.tenant_id AND rc.repair_case_id = b.repair_case_id
    WHERE b.deleted_at IS NULL AND b.status IN ('READY','HELD')
    GROUP BY b.tenant_id, b.branch_id, rc.equipment_category
),
d AS (
    SELECT tenant_id, branch_id, equipment_category, COUNT(*) AS dm_boxes_in_depot,
           SUM(CASE WHEN days_in_depot >= 30 THEN 1 ELSE 0 END) AS dm_boxes_30d_plus
    FROM rpt.vw_damaged_stock
    GROUP BY tenant_id, branch_id, equipment_category
),
k AS (
    SELECT tenant_id, branch_id, equipment_category FROM c  UNION
    SELECT tenant_id, branch_id, equipment_category FROM a  UNION
    SELECT tenant_id, branch_id, equipment_category FROM w  UNION
    SELECT tenant_id, branch_id, equipment_category FROM cl UNION
    SELECT tenant_id, branch_id, equipment_category FROM p  UNION
    SELECT tenant_id, branch_id, equipment_category FROM ch UNION
    SELECT tenant_id, branch_id, equipment_category FROM d
)
SELECT k.tenant_id,
       k.branch_id,
       k.equipment_category,
       ISNULL(c.open_cases, 0)                     AS open_cases,
       ISNULL(c.cases_estimating, 0)               AS cases_estimating,
       ISNULL(c.cases_awaiting_approval, 0)        AS cases_awaiting_approval,
       ISNULL(c.cases_ready_for_repair, 0)         AS cases_ready_for_repair,
       ISNULL(c.cases_in_repair, 0)                AS cases_in_repair,
       ISNULL(c.open_estimate_sla_breached, 0)     AS open_estimate_sla_breached,
       ISNULL(c.open_repair_sla_breached, 0)       AS open_repair_sla_breached,
       ISNULL(a.estimates_waiting_owner, 0)        AS estimates_waiting_owner,
       ISNULL(a.estimates_waiting_owner_3d, 0)     AS estimates_waiting_owner_3d,
       ISNULL(w.open_work_orders, 0)               AS open_work_orders,
       ISNULL(w.overdue_work_orders, 0)            AS overdue_work_orders,
       ISNULL(w.work_orders_awaiting_qc, 0)        AS work_orders_awaiting_qc,
       ISNULL(cl.open_cleaning_jobs, 0)            AS open_cleaning_jobs,
       ISNULL(p.open_pti_jobs, 0)                  AS open_pti_jobs,
       ISNULL(ch.unreleased_charge_lines, 0)       AS unreleased_charge_lines,
       ISNULL(ch.held_charge_lines, 0)             AS held_charge_lines,
       ISNULL(d.dm_boxes_in_depot, 0)              AS dm_boxes_in_depot,
       ISNULL(d.dm_boxes_30d_plus, 0)              AS dm_boxes_30d_plus
FROM k
LEFT JOIN c  ON c.tenant_id  = k.tenant_id AND c.branch_id  = k.branch_id AND EXISTS (SELECT c.equipment_category  INTERSECT SELECT k.equipment_category)
LEFT JOIN a  ON a.tenant_id  = k.tenant_id AND a.branch_id  = k.branch_id AND EXISTS (SELECT a.equipment_category  INTERSECT SELECT k.equipment_category)
LEFT JOIN w  ON w.tenant_id  = k.tenant_id AND w.branch_id  = k.branch_id AND EXISTS (SELECT w.equipment_category  INTERSECT SELECT k.equipment_category)
LEFT JOIN cl ON cl.tenant_id = k.tenant_id AND cl.branch_id = k.branch_id AND EXISTS (SELECT cl.equipment_category INTERSECT SELECT k.equipment_category)
LEFT JOIN p  ON p.tenant_id  = k.tenant_id AND p.branch_id  = k.branch_id AND EXISTS (SELECT p.equipment_category  INTERSECT SELECT k.equipment_category)
LEFT JOIN ch ON ch.tenant_id = k.tenant_id AND ch.branch_id = k.branch_id AND EXISTS (SELECT ch.equipment_category INTERSECT SELECT k.equipment_category)
LEFT JOIN d  ON d.tenant_id  = k.tenant_id AND d.branch_id  = k.branch_id AND EXISTS (SELECT d.equipment_category  INTERSECT SELECT k.equipment_category);
GO
PRINT 'rpt.vw_depot_kpi_category created or brought up to date.';
GO
