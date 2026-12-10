-- ============================================================
-- GECKO REVENUE — M&R DISCOUNT LINES (shared batch 7 #2, owner 2026-12-02)
-- Script: 89_repair_discount_lines.sql   (after 88_repair_tariff_extras.sql)   REPAIR_RUN 067
-- Owner:  S05 Commercial & Rating
--
--   billing.container_repair_charge   a CONTRACT tariff's discount reaches Revenue as one negative line (its charge code, VAT as the
--                                     lines it reduces): ck_container_repair_charge__values allows amount < 0 with unit_rate <= 0 and
--                                     tax_amount <= 0. Every line allowed today stays allowed; no row is changed.
--
-- The invoice keeps its own CHECK (subtotal >= 0): the API refuses an M&R invoice whose discounts are more than its charges.
-- TOS / Trucking / Freight charges never use this table. Idempotent; the swap runs in one transaction (never a moment without
-- the CHECK). Without it: everything works as before; an M&R release with a discount line is refused by the database.
-- ============================================================

USE gecko_revenue;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID('billing.container_repair_charge') IS NULL
    THROW 50890, '89_repair_discount_lines: run 81 (container repair charges) first.', 1;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_container_repair_charge__values'
               AND parent_object_id = OBJECT_ID('billing.container_repair_charge') AND definition LIKE '%[[]amount]<(0)%')
BEGIN
    BEGIN TRANSACTION;
    IF OBJECT_ID('billing.ck_container_repair_charge__values', 'C') IS NOT NULL
        ALTER TABLE billing.container_repair_charge DROP CONSTRAINT ck_container_repair_charge__values;
    ALTER TABLE billing.container_repair_charge WITH CHECK ADD CONSTRAINT ck_container_repair_charge__values
        CHECK (quantity > 0 AND discount_amount >= 0 AND tax_rate >= 0
               AND ((unit_rate >= 0 AND tax_amount >= 0) OR (amount < 0 AND unit_rate <= 0 AND tax_amount <= 0)));
    COMMIT;
END
GO

SELECT name, definition FROM sys.check_constraints WHERE name = 'ck_container_repair_charge__values';
GO
