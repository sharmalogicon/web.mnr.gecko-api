-- ============================================================
-- GECKO REPAIR — EXCHANGE RATES ON M&R DOCUMENTS (R24 "Repair" rows, batch 8, owner 2026-12-05)   DRAFT, run number 068
-- Database: gecko_repair. Additive: nullable columns and CHECKs on them only; no row is changed. Re-runnable.
--
-- Owner 2026-12-05: "keep the currency to default but configurable". The estimate's rate to the depot currency is taken from gecko_master
-- (IFxRates, owner as party) at create and while DRAFT, frozen at submit; a revision takes a new one. A tariff in another currency is
-- converted per line (4 dp) and the line keeps the tariff's own amount, currency and rate.
--   est.estimate          + fx_rate_type (the rate's source: BOOKING / BANK_BOT / MANUAL), fx_rate_date, fx_rate_id (soft ref, gecko_master)
--                           (fx_rate_to_depot exists already)
--   est.estimate_line     + tariff_amount, tariff_currency_code, tariff_fx_rate   (a line priced from a tariff in another currency)
--   charge.billable_item  + tariff_amount, tariff_currency_code, tariff_fx_rate   (cleaning, PTI, call-out, survey priced in another currency)
--   part.goods_receipt    + fx_rate, fx_rate_type, fx_rate_date                    (depot units per 1 receipt unit, kept at posting)
--   work.wo_sublet        + fx_rate                                                (work-order units per 1 sublet unit: a vendor quoting in its currency)
-- Temporal tables: SQL Server adds the nullable columns to their history tables too.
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

-- est.estimate
IF COL_LENGTH('est.estimate', 'fx_rate_type') IS NULL ALTER TABLE est.estimate ADD fx_rate_type VARCHAR(20) NULL;
IF COL_LENGTH('est.estimate', 'fx_rate_date') IS NULL ALTER TABLE est.estimate ADD fx_rate_date DATE NULL;
IF COL_LENGTH('est.estimate', 'fx_rate_id') IS NULL ALTER TABLE est.estimate ADD fx_rate_id UNIQUEIDENTIFIER NULL;
GO
IF OBJECT_ID('est.ck_estimate__fx_rate', 'C') IS NULL
    ALTER TABLE est.estimate WITH CHECK ADD CONSTRAINT ck_estimate__fx_rate CHECK (fx_rate_to_depot IS NULL OR fx_rate_to_depot > 0);
GO

-- est.estimate_line
IF COL_LENGTH('est.estimate_line', 'tariff_amount') IS NULL ALTER TABLE est.estimate_line ADD tariff_amount DECIMAL(18, 4) NULL;
IF COL_LENGTH('est.estimate_line', 'tariff_currency_code') IS NULL ALTER TABLE est.estimate_line ADD tariff_currency_code CHAR(3) NULL;
IF COL_LENGTH('est.estimate_line', 'tariff_fx_rate') IS NULL ALTER TABLE est.estimate_line ADD tariff_fx_rate DECIMAL(18, 8) NULL;
GO
IF OBJECT_ID('est.ck_estimate_line__tariff_fx', 'C') IS NULL
    ALTER TABLE est.estimate_line WITH CHECK ADD CONSTRAINT ck_estimate_line__tariff_fx
        CHECK ((tariff_currency_code IS NULL AND tariff_fx_rate IS NULL AND tariff_amount IS NULL)
               OR (tariff_currency_code IS NOT NULL AND tariff_fx_rate IS NOT NULL AND tariff_fx_rate > 0 AND tariff_amount IS NOT NULL));
GO

-- charge.billable_item
IF COL_LENGTH('charge.billable_item', 'tariff_amount') IS NULL ALTER TABLE charge.billable_item ADD tariff_amount DECIMAL(18, 4) NULL;
IF COL_LENGTH('charge.billable_item', 'tariff_currency_code') IS NULL ALTER TABLE charge.billable_item ADD tariff_currency_code CHAR(3) NULL;
IF COL_LENGTH('charge.billable_item', 'tariff_fx_rate') IS NULL ALTER TABLE charge.billable_item ADD tariff_fx_rate DECIMAL(18, 8) NULL;
GO
IF OBJECT_ID('charge.ck_billable_item__tariff_fx', 'C') IS NULL
    ALTER TABLE charge.billable_item WITH CHECK ADD CONSTRAINT ck_billable_item__tariff_fx
        CHECK ((tariff_currency_code IS NULL AND tariff_fx_rate IS NULL AND tariff_amount IS NULL)
               OR (tariff_currency_code IS NOT NULL AND tariff_fx_rate IS NOT NULL AND tariff_fx_rate > 0 AND tariff_amount IS NOT NULL));
GO

-- part.goods_receipt
IF COL_LENGTH('part.goods_receipt', 'fx_rate') IS NULL ALTER TABLE part.goods_receipt ADD fx_rate DECIMAL(18, 8) NULL;
IF COL_LENGTH('part.goods_receipt', 'fx_rate_type') IS NULL ALTER TABLE part.goods_receipt ADD fx_rate_type VARCHAR(20) NULL;
IF COL_LENGTH('part.goods_receipt', 'fx_rate_date') IS NULL ALTER TABLE part.goods_receipt ADD fx_rate_date DATE NULL;
GO
IF OBJECT_ID('part.ck_goods_receipt__fx_rate', 'C') IS NULL
    ALTER TABLE part.goods_receipt WITH CHECK ADD CONSTRAINT ck_goods_receipt__fx_rate CHECK (fx_rate IS NULL OR fx_rate > 0);
GO

-- work.wo_sublet
IF COL_LENGTH('work.wo_sublet', 'fx_rate') IS NULL ALTER TABLE work.wo_sublet ADD fx_rate DECIMAL(18, 8) NULL;
GO
IF OBJECT_ID('work.ck_wo_sublet__fx_rate', 'C') IS NULL
    ALTER TABLE work.wo_sublet WITH CHECK ADD CONSTRAINT ck_wo_sublet__fx_rate CHECK (fx_rate IS NULL OR fx_rate > 0);
GO

IF COL_LENGTH('est.estimate', 'fx_rate_id') IS NULL OR COL_LENGTH('est.estimate_line', 'tariff_fx_rate') IS NULL
   OR COL_LENGTH('charge.billable_item', 'tariff_fx_rate') IS NULL OR COL_LENGTH('part.goods_receipt', 'fx_rate_date') IS NULL
   OR COL_LENGTH('work.wo_sublet', 'fx_rate') IS NULL
    THROW 50291, '29_fx_rates: a column is missing.', 1;
PRINT '>> gecko_repair 29_fx_rates completed.';
GO
