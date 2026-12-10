-- ============================================================
-- GECKO REPAIR — DISCOUNT LINES ON THE M&R ESTIMATE + WORK-START SURCHARGE (shared batch 7, owner 2026-12-02)   DRAFT, run number 066
-- Database: gecko_repair. Schema only: CHECK constraints are widened, no column, table or row is changed. Re-runnable.
--
-- #2  A CONTRACT tariff's discounts become one DISCOUNT line each on the estimate (price_source DISCOUNT, the tariff discount's id in
--     container_repair_surcharge_id, a negative sundry_amount / line_total), and so a negative billable item / release line.
--       est.estimate_line   ck_estimate_line__price_source  + 'DISCOUNT'
--                           ck_estimate_line__surcharge     a DISCOUNT line names its tariff row as a SURCHARGE line does
--                           ck_estimate_line__amounts       sundry_amount < 0 only on a DISCOUNT line (labour / material 0 there)
--                           ck_estimate_line__approved      a DISCOUNT line is approved at an amount between its total and 0
--       est.estimate        ck_estimate__amounts            sundry_total may be negative (discounts); total_amount stays >= 0
--       charge.billable_item / charge.charge_release_line  ck_..__values: a negative amount (and unit rate) only for an ESTIMATE_LINE
--     charge.charge_release keeps total_amount >= 0 (the API refuses a release whose discounts are more than its charges).
-- #3  The tariff's after-hours surcharge billed when a work order starts in the depot's after-hours window:
--       charge.billable_item ck_billable_item__reason       + 'WORK_START'
-- Every value allowed today stays allowed; nothing existing changes meaning. Each swap runs in one transaction (never a moment
-- without the CHECK), and only when the constraint does not already read the new way.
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

-- est.estimate_line: price source
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_estimate_line__price_source' AND parent_object_id = OBJECT_ID('est.estimate_line')
               AND definition LIKE '%DISCOUNT%')
BEGIN
    BEGIN TRANSACTION;
    IF OBJECT_ID('est.ck_estimate_line__price_source', 'C') IS NOT NULL ALTER TABLE est.estimate_line DROP CONSTRAINT ck_estimate_line__price_source;
    ALTER TABLE est.estimate_line WITH CHECK ADD CONSTRAINT ck_estimate_line__price_source
        CHECK (price_source IN ('TARIFF', 'MANUAL', 'SURCHARGE', 'DISCOUNT'));
    COMMIT;
END
GO

-- est.estimate_line: a SURCHARGE or DISCOUNT line names its tariff row (container_repair_surcharge_id), no rate
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_estimate_line__surcharge' AND parent_object_id = OBJECT_ID('est.estimate_line')
               AND definition LIKE '%DISCOUNT%')
BEGIN
    BEGIN TRANSACTION;
    IF OBJECT_ID('est.ck_estimate_line__surcharge', 'C') IS NOT NULL ALTER TABLE est.estimate_line DROP CONSTRAINT ck_estimate_line__surcharge;
    ALTER TABLE est.estimate_line WITH CHECK ADD CONSTRAINT ck_estimate_line__surcharge
        CHECK ((price_source IN ('SURCHARGE', 'DISCOUNT') AND container_repair_surcharge_id IS NOT NULL AND container_repair_rate_id IS NULL)
               OR (price_source NOT IN ('SURCHARGE', 'DISCOUNT') AND container_repair_surcharge_id IS NULL));
    COMMIT;
END
GO

-- est.estimate_line: amounts (a DISCOUNT line: sundry only, not positive)
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_estimate_line__amounts' AND parent_object_id = OBJECT_ID('est.estimate_line')
               AND definition LIKE '%DISCOUNT%')
BEGIN
    BEGIN TRANSACTION;
    IF OBJECT_ID('est.ck_estimate_line__amounts', 'C') IS NOT NULL ALTER TABLE est.estimate_line DROP CONSTRAINT ck_estimate_line__amounts;
    ALTER TABLE est.estimate_line WITH CHECK ADD CONSTRAINT ck_estimate_line__amounts
        CHECK (labour_hours >= 0 AND labour_rate >= 0 AND labour_amount >= 0 AND material_amount >= 0
               AND (sundry_amount >= 0 OR price_source = 'DISCOUNT')
               AND (price_source <> 'DISCOUNT' OR (sundry_amount <= 0 AND labour_amount = 0 AND material_amount = 0)));
    COMMIT;
END
GO

-- est.estimate_line: approved amount (a DISCOUNT line: between its total and 0)
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_estimate_line__approved' AND parent_object_id = OBJECT_ID('est.estimate_line')
               AND definition LIKE '%DISCOUNT%')
BEGIN
    BEGIN TRANSACTION;
    IF OBJECT_ID('est.ck_estimate_line__approved', 'C') IS NOT NULL ALTER TABLE est.estimate_line DROP CONSTRAINT ck_estimate_line__approved;
    ALTER TABLE est.estimate_line WITH CHECK ADD CONSTRAINT ck_estimate_line__approved
        CHECK ((line_status = 'PENDING' AND approved_amount IS NULL)
               OR (line_status = 'REJECTED' AND (approved_amount IS NULL OR approved_amount = 0))
               OR (line_status = 'APPROVED' AND approved_amount IS NOT NULL
                   AND ((approved_amount >= 0 AND approved_amount <= line_total)
                        OR (price_source = 'DISCOUNT' AND approved_amount <= 0 AND approved_amount >= line_total))));
    COMMIT;
END
GO

-- est.estimate: sundry_total may be negative (discounts); the total, the splits and the approved amount stay >= 0
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_estimate__amounts' AND parent_object_id = OBJECT_ID('est.estimate')
               AND definition NOT LIKE '%sundry_total%')
BEGIN
    BEGIN TRANSACTION;
    IF OBJECT_ID('est.ck_estimate__amounts', 'C') IS NOT NULL ALTER TABLE est.estimate DROP CONSTRAINT ck_estimate__amounts;
    ALTER TABLE est.estimate WITH CHECK ADD CONSTRAINT ck_estimate__amounts
        CHECK (labour_total >= 0 AND material_total >= 0 AND total_amount >= 0 AND owner_amount >= 0 AND user_amount >= 0 AND other_amount >= 0
               AND (approved_amount IS NULL OR (approved_amount >= 0 AND approved_amount <= total_amount)));
    COMMIT;
END
GO

-- charge.billable_item: a negative amount only for an estimate line (its DISCOUNT line)
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_billable_item__values' AND parent_object_id = OBJECT_ID('charge.billable_item')
               AND definition LIKE '%ESTIMATE_LINE%')
BEGIN
    BEGIN TRANSACTION;
    IF OBJECT_ID('charge.ck_billable_item__values', 'C') IS NOT NULL ALTER TABLE charge.billable_item DROP CONSTRAINT ck_billable_item__values;
    ALTER TABLE charge.billable_item WITH CHECK ADD CONSTRAINT ck_billable_item__values
        CHECK (quantity > 0 AND ((unit_rate >= 0 AND amount >= 0) OR (source_type = 'ESTIMATE_LINE' AND unit_rate <= 0 AND amount < 0)));
    COMMIT;
END
GO

-- charge.charge_release_line: the same
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_charge_release_line__values' AND parent_object_id = OBJECT_ID('charge.charge_release_line')
               AND definition LIKE '%ESTIMATE_LINE%')
BEGIN
    BEGIN TRANSACTION;
    IF OBJECT_ID('charge.ck_charge_release_line__values', 'C') IS NOT NULL ALTER TABLE charge.charge_release_line DROP CONSTRAINT ck_charge_release_line__values;
    ALTER TABLE charge.charge_release_line WITH CHECK ADD CONSTRAINT ck_charge_release_line__values
        CHECK (line_no >= 1 AND quantity > 0 AND ((unit_rate >= 0 AND amount >= 0) OR (source_type = 'ESTIMATE_LINE' AND unit_rate <= 0 AND amount < 0)));
    COMMIT;
END
GO

-- charge.billable_item: ready reason + WORK_START (#3)
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_billable_item__reason' AND parent_object_id = OBJECT_ID('charge.billable_item')
               AND definition LIKE '%WORK_START%')
BEGIN
    BEGIN TRANSACTION;
    IF OBJECT_ID('charge.ck_billable_item__reason', 'C') IS NOT NULL ALTER TABLE charge.billable_item DROP CONSTRAINT ck_billable_item__reason;
    ALTER TABLE charge.billable_item WITH CHECK ADD CONSTRAINT ck_billable_item__reason
        CHECK (ready_reason IN ('ON_APPROVAL', 'ON_COMPLETION', 'MANUAL', 'WORK_START'));
    COMMIT;
END
GO

SELECT t.name AS [table], c.name AS [check], c.definition
FROM sys.check_constraints c JOIN sys.tables t ON t.object_id = c.parent_object_id
WHERE c.name IN ('ck_estimate_line__price_source', 'ck_estimate_line__surcharge', 'ck_estimate_line__amounts', 'ck_estimate_line__approved',
                 'ck_estimate__amounts', 'ck_billable_item__values', 'ck_charge_release_line__values', 'ck_billable_item__reason');
GO
