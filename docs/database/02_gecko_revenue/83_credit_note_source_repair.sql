-- ============================================================
-- GECKO REVENUE — CREDIT NOTES ON M&R INVOICES (Repair P6 open item, owner 2026-11-28)
-- Script: 83_credit_note_source_repair.sql (REPAIR_RUN 057)
-- Owner:  S05 Commercial & Rating
--
-- A container M&R invoice (billing.invoice + billing.container_repair_invoice_line, Repair P6)
-- is credited through the same /api/revenue/credit-notes as TOS, Trucking and Fleet. The note
-- says what the invoice billed: source REPAIR (module code REPAIR, runs 049–054). Widens
-- ck_credit_note__source (additive: every existing value stays allowed — same as run 055).
-- The history table carries no CHECK. Idempotent.
-- ============================================================

USE gecko_revenue;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

IF OBJECT_ID('billing.credit_note') IS NULL
    THROW 50770, '83_credit_note_source_repair: billing.credit_note is missing (Fleet run 055, 61_credit_note.sql).', 1;
IF OBJECT_ID('billing.container_repair_invoice_line') IS NULL
    THROW 50771, '83_credit_note_source_repair: run 81_repair_charge.sql first.', 1;
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_credit_note__source' AND parent_object_id = OBJECT_ID('billing.credit_note'))
    ALTER TABLE billing.credit_note DROP CONSTRAINT ck_credit_note__source;
ALTER TABLE billing.credit_note WITH CHECK ADD CONSTRAINT ck_credit_note__source
    CHECK (source IN ('TOS', 'TRUCKING', 'FLEET', 'REPAIR', 'FREIGHT'));   -- FREIGHT: gecko_revenue 84 may have run before this
GO
