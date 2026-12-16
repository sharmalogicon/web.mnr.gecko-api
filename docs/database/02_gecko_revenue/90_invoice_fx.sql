-- ============================================================
-- GECKO REVENUE — EXCHANGE RATE OF A FOREIGN-CURRENCY TAX DOCUMENT (R24 DB change 3, shared batch 8, owner 2026-12-05)
-- Script: 90_invoice_fx.sql   (REPAIR_RUN 073; drafted as 081)
-- Owner:  S05 Commercial & Rating
--
-- billing.invoice_fx: one row per M&R invoice or credit note issued in another currency than the tenant's base currency (THB):
-- the rate taken at the tax point (the issue date, per revenue.fx_rate_type / revenue.fx_rate_day), its type, side and date,
-- and the base-currency value, VAT (7 % of the base value, one stored figure) and total that the PDF prints and the books post.
-- A credit note keeps the rate of its original invoice. A side table, like billing.invoice_due: no live query reads a new
-- column, a document without a row is in base currency (rate 1). THB documents never get a row.
--
-- 2026-12-11: also lets a REPAIR CONTRACT name no party (D4); see the end of the script.
-- Additive: one new table, RLS predicates ADDED to the policy (never dropped). Idempotent. Without it nothing changes for THB;
-- a foreign-currency M&R invoice is refused until it has run.
-- ============================================================

USE gecko_revenue;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

IF OBJECT_ID('billing.invoice_fx') IS NULL
    CREATE TABLE billing.invoice_fx (
        document_id         UNIQUEIDENTIFIER    NOT NULL CONSTRAINT pk_invoice_fx PRIMARY KEY,   -- billing.invoice or billing.credit_note
        tenant_id           UNIQUEIDENTIFIER    NOT NULL,
        document_kind       VARCHAR(12)         NOT NULL,
        invoice_id          UNIQUEIDENTIFIER    NOT NULL,   -- the invoice (of a credit note: its original invoice)
        currency_code       VARCHAR(3)          NOT NULL,   -- the document's
        base_currency_code  VARCHAR(3)          NOT NULL,
        fx_rate             DECIMAL(18,8)       NOT NULL,   -- 1 document currency unit in base currency
        rate_type           VARCHAR(20)         NOT NULL,   -- BANK_BOT, BOOKING, MANUAL ... (lookup.fx_rate / commercial.tenant_fx_rate)
        rate_side           VARCHAR(10)         NOT NULL,   -- MID, BUYING, SELLING
        rate_date           DATE                NOT NULL,
        fx_rate_id          UNIQUEIDENTIFIER    NULL,
        base_value_amount   DECIMAL(18,2)       NOT NULL,   -- value before VAT in base currency
        base_tax_amount     DECIMAL(18,2)       NOT NULL,   -- VAT in base currency: VAT rate x base value
        base_total_amount   DECIMAL(18,2)       NOT NULL,
        created_at          DATETIMEOFFSET(7)   NOT NULL CONSTRAINT df_invoice_fx__created_at DEFAULT (SYSUTCDATETIME() AT TIME ZONE 'UTC'),
        created_by          UNIQUEIDENTIFIER    NULL,
        CONSTRAINT ck_invoice_fx__kind CHECK (document_kind IN ('INVOICE', 'CREDIT_NOTE')),
        CONSTRAINT ck_invoice_fx__side CHECK (rate_side IN ('MID', 'BUYING', 'SELLING')),
        CONSTRAINT ck_invoice_fx__rate CHECK (fx_rate > 0),
        CONSTRAINT ck_invoice_fx__currency CHECK (currency_code <> base_currency_code),
        CONSTRAINT ck_invoice_fx__total CHECK (base_total_amount = base_value_amount + base_tax_amount),
        INDEX ix_invoice_fx__invoice (tenant_id, invoice_id)
    );
GO

-- RLS: predicates are ADDED, the policy is never dropped (dynamic SQL: compiled only when the predicates are missing).
IF NOT EXISTS (SELECT 1 FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('billing.invoice_fx'))
    EXEC (N'ALTER SECURITY POLICY dbo.tenant_isolation_policy
        ADD FILTER PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON billing.invoice_fx,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON billing.invoice_fx AFTER INSERT,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON billing.invoice_fx AFTER UPDATE;');
GO

-- Written once with its document; never changed.
DENY UPDATE, DELETE ON billing.invoice_fx TO gecko_app;
DENY UPDATE, DELETE ON billing.invoice_fx TO gecko_system;
GO

-- D4 (shared batch 8, 2026-12-11): a REPAIR CONTRACT may name no party (a rate card a client depot names by its number).
-- Every other module keeps the rule; the constraint only gets looser, so every existing row still passes (WITH CHECK).
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_schedule__contract_scope' AND parent_object_id = OBJECT_ID('tariff.schedule')
           AND definition NOT LIKE '%REPAIR%')
BEGIN
    BEGIN TRANSACTION;
    ALTER TABLE tariff.schedule DROP CONSTRAINT ck_schedule__contract_scope;
    ALTER TABLE tariff.schedule WITH CHECK ADD CONSTRAINT ck_schedule__contract_scope CHECK
        (schedule_type <> 'CONTRACT' OR booking_ref IS NULL AND (agent_party_id IS NOT NULL OR forwarder_party_id IS NOT NULL OR customer_party_id IS NOT NULL
         OR module_code = 'REPAIR'));
    COMMIT;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_schedule__contract_scope' AND parent_object_id = OBJECT_ID('tariff.schedule')
               AND definition LIKE '%REPAIR%' AND is_not_trusted = 0)
    THROW 50901, '90_invoice_fx: ck_schedule__contract_scope was not replaced.', 1;
GO

IF (SELECT COUNT(*) FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('billing.invoice_fx')) <> 3
    THROW 50900, '90_invoice_fx: the RLS predicates are not complete.', 1;
IF OBJECT_ID('dbo.usp_record_script') IS NOT NULL
    EXEC dbo.usp_record_script '90_invoice_fx.sql', N'R24: billing.invoice_fx (rate of a foreign-currency M&R invoice / credit note, RLS); REPAIR CONTRACT may name no party';
PRINT '>> 90_invoice_fx.sql completed.';
GO
