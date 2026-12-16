-- ============================================================
-- GECKO MASTER DATA — M&R BILLING SETTINGS (shared batch 8, owner 2026-12-05)
-- Script: 103_repair_billing_settings.sql   (REPAIR_RUN 072; drafted as 080)
-- Renumbered 2026-12-11: first drafted and run locally (2026-12-05) as gecko_master 86, which Freight also uses
-- (86_freight_charge_kind.sql). The local dbo.schema_version row was renamed to this name; nothing else changed.
--
-- Owner 2026-12-05: "keep the currency to default but configurable"; the accountant points on the invoice form are settings
-- whose defaults print exactly what prints today. Declared here because gecko_master owns every tenant setting
-- (lookup.setting_definition + config.tenant_setting), whichever module reads it. Values are set per tenant (and per branch
-- where the scope is BRANCH) through the existing settings routes; nothing is set here, so every tenant keeps today's output.
--
--   revenue.base_currency             STRING  THB             TENANT  the tenant's base (tax) currency
--   revenue.fx_rate_type              STRING  MID             TENANT  MID | BUYING | SELLING: which BOT rate a foreign-currency invoice takes
--   revenue.fx_rate_day               STRING  DOCUMENT_DATE   TENANT  DOCUMENT_DATE | PREVIOUS_BUSINESS_DAY: the rate of which day
--   revenue.invoice_form.copies       STRING  ORIGINAL        BRANCH  ORIGINAL | ORIGINAL_AND_COPY
--   revenue.invoice_form.titles       JSON    (empty)         BRANCH  {"TAX_INVOICE":{"en":"..","th":".."}, ...}; empty = the built-in titles
--   revenue.invoice_form.amount_in_words STRING NONE          BRANCH  NONE | TH | EN | BOTH (the base-currency total)
--   revenue.invoice_form.signatures   JSON    (empty)         BRANCH  [{"en":"Received by","th":"ผู้รับสินค้า"}, ...]; empty = one "Authorised signature"
--   revenue.invoice_form.terms_text   STRING  (empty)         BRANCH  printed under the totals; empty = nothing
--   revenue.invoice_form.no_tax_id_text STRING —             BRANCH  what a buyer without a tax id prints (today an em dash)
--   billing.repair_wht_rate           DECIMAL 3               TENANT  withholding tax % on M&R services (0 = none)
--   billing.repair_wht_rate_by_kind   JSON    (empty)         TENANT  {"PTI":3,"SURVEY":3}: per charge kind (charge_profile.charge_kind)
--
-- Additive, idempotent (MERGE on the key; a definition already there keeps its default). Run as sysadmin.
-- ============================================================

USE gecko_master;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
GO

IF NOT (IS_SRVROLEMEMBER('sysadmin') = 1)
BEGIN
    RAISERROR('Run as sysadmin. lookup.* is read-only for both application logins.', 16, 1);
    SET NOEXEC ON;
END
GO

MERGE lookup.setting_definition AS t
USING (VALUES
    ('revenue.base_currency', 'STRING', N'THB', 'TENANT', 'REVENUE',
     N'The tenant''s base (tax) currency. A document in another currency prints its value, VAT and total in this one too.'),
    ('revenue.fx_rate_type', 'STRING', N'MID', 'TENANT', 'REVENUE',
     N'Which published rate a foreign-currency invoice takes at its tax point: MID, BUYING or SELLING.'),
    ('revenue.fx_rate_day', 'STRING', N'DOCUMENT_DATE', 'TENANT', 'REVENUE',
     N'The rate of which day: DOCUMENT_DATE (the issue date) or PREVIOUS_BUSINESS_DAY.'),
    ('revenue.invoice_form.copies', 'STRING', N'ORIGINAL', 'BRANCH', 'REVENUE',
     N'Copies on the tax invoice / credit note PDF: ORIGINAL or ORIGINAL_AND_COPY.'),
    ('revenue.invoice_form.titles', 'JSON', NULL, 'BRANCH', 'REVENUE',
     N'Document titles per type, e.g. {"TAX_INVOICE":{"en":"TAX INVOICE","th":"ใบกำกับภาษี"}}. Empty = the built-in titles.'),
    ('revenue.invoice_form.amount_in_words', 'STRING', N'NONE', 'BRANCH', 'REVENUE',
     N'Print the total in words: NONE, TH, EN or BOTH.'),
    ('revenue.invoice_form.signatures', 'JSON', NULL, 'BRANCH', 'REVENUE',
     N'Signature boxes, e.g. [{"en":"Received by","th":"ผู้รับ"},{"en":"Authorised signature","th":"ผู้มีอำนาจลงนาม"}]. Empty = one authorised signature.'),
    ('revenue.invoice_form.terms_text', 'STRING', NULL, 'BRANCH', 'REVENUE',
     N'Terms printed under the totals. Empty = none.'),
    ('revenue.invoice_form.no_tax_id_text', 'STRING', N'—', 'BRANCH', 'REVENUE',
     N'What the buyer''s tax id prints when it has none.'),
    ('billing.repair_wht_rate', 'DECIMAL', N'3', 'TENANT', 'REVENUE',
     N'Withholding tax % on M&R services (0 = none).'),
    ('billing.repair_wht_rate_by_kind', 'JSON', NULL, 'TENANT', 'REVENUE',
     N'Withholding tax % per charge kind on M&R lines, e.g. {"PTI":3}. A kind not named takes billing.repair_wht_rate.')
) AS s (setting_key, value_type, default_value, allowed_scope, owning_module, description_en)
   ON t.setting_key = s.setting_key
WHEN NOT MATCHED THEN
    INSERT (setting_key, value_type, default_value, allowed_scope, owning_module, description_en)
    VALUES (s.setting_key, s.value_type, s.default_value, s.allowed_scope, s.owning_module, s.description_en);
GO

IF (SELECT COUNT(*) FROM lookup.setting_definition WHERE setting_key IN ('revenue.base_currency', 'revenue.fx_rate_type', 'revenue.fx_rate_day',
        'revenue.invoice_form.copies', 'revenue.invoice_form.titles', 'revenue.invoice_form.amount_in_words', 'revenue.invoice_form.signatures',
        'revenue.invoice_form.terms_text', 'revenue.invoice_form.no_tax_id_text', 'billing.repair_wht_rate', 'billing.repair_wht_rate_by_kind')) <> 11
    THROW 51030, '103_repair_billing_settings: not every setting is declared.', 1;
GO

IF OBJECT_ID('dbo.usp_record_script') IS NOT NULL
    EXEC dbo.usp_record_script '103_repair_billing_settings.sql', N'M&R billing settings: base currency, FX rate type/day, invoice form, WHT on REPAIR';
GO

PRINT '>> 103_repair_billing_settings.sql completed.';
GO
