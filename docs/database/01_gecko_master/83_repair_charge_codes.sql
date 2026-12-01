-- ============================================================
-- GECKO MASTER DATA — REPAIR (M&R) CHARGE CODES (R7, owner 2026-12-01)
-- Script: 83_repair_charge_codes.sql
--
-- The codes the Repair module bills with by default, per tenant that uses REPAIR, each with a CREDIT variant (Revenue
-- takes the tenant's LINE / CREDIT variant of the code, else CUSTOMER / CREDIT):
--   REPAIR      repair labour and material                        (estimate lines)
--   WASHING     container washing   setting CLEANING_CHARGE_CODE  (cleaning jobs)
--   PTI         reefer pre-trip     setting PTI_CHARGE_CODE       (PTI jobs)
--   EMERGENCY   incident call-out   setting CALLOUT_CHARGE_CODE   (incidents)
-- New variants: LINE / CREDIT, VAT7 + WHT3 (a service), 30 days. An existing code or variant is never changed, with one
-- exception: SCT's WASHING was inactive and is switched on (owner 2026-12-01).
-- A tenant that starts using Repair is added to @tenants below. Ids, not gecko_identity: Azure SQL has no cross-database
-- queries. A tenant without charge codes in this database is skipped.
-- Idempotent.
-- ============================================================

USE gecko_master;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

SET NOCOUNT ON;
GO

EXEC sp_set_session_context @key = N'IsSystemContext', @value = 1;
GO

DECLARE @tenants TABLE (tenant_id UNIQUEIDENTIFIER NOT NULL PRIMARY KEY);
INSERT @tenants VALUES
    ('C458E785-33A5-F111-9B0D-00919E4766D5'),   -- SCT
    ('7259E785-33A5-F111-9B0D-00919E4766D5'),   -- SSS
    ('7E570000-0000-0000-0000-000000000001');   -- SCT-TEST (local test fixture)
DELETE tn FROM @tenants tn WHERE NOT EXISTS (SELECT 1 FROM commercial.charge_code c WHERE c.tenant_id = tn.tenant_id);

DECLARE @codes TABLE (charge_code VARCHAR(15) COLLATE DATABASE_DEFAULT NOT NULL PRIMARY KEY, description_en NVARCHAR(200) NOT NULL,
    description_local NVARCHAR(200) NULL, charge_type VARCHAR(20) NOT NULL, billing_unit_code VARCHAR(20) NOT NULL);
INSERT @codes VALUES
    ('REPAIR',    N'Repair labour and material', N'ค่าซ่อมตู้ (แรงงานและวัสดุ)', 'REPAIR', 'LUMP_SUM'),
    ('WASHING',   N'Container washing',          N'ค่าล้างตู้',                'VAS',    'PER_CONTAINER'),
    ('PTI',       N'Reefer pre-trip inspection', N'ค่าตรวจสอบตู้เย็น (PTI)',   'REPAIR', 'PER_CONTAINER'),
    ('EMERGENCY', N'Emergency call-out',         N'ค่าบริการฉุกเฉิน',           'REPAIR', 'LUMP_SUM');

INSERT INTO commercial.charge_code (tenant_id, charge_code, description_en, description_local, module_code, charge_type, charge_category, billing_unit_code, is_by_service)
SELECT tn.tenant_id, c.charge_code, c.description_en, c.description_local, 'REPAIR', c.charge_type, 'GENERAL', c.billing_unit_code, 0
FROM @tenants tn CROSS JOIN @codes c
WHERE NOT EXISTS (SELECT 1 FROM commercial.charge_code x WHERE x.tenant_id = tn.tenant_id AND x.deleted_at IS NULL AND x.charge_code = c.charge_code);
PRINT CONCAT('>> repair charge codes added: ', @@ROWCOUNT);

-- SCT's WASHING: the code and its CREDIT variant on again.
UPDATE commercial.charge_code SET is_active = 1
WHERE tenant_id = 'C458E785-33A5-F111-9B0D-00919E4766D5' AND charge_code = 'WASHING' AND deleted_at IS NULL AND is_active = 0;
PRINT CONCAT('>> SCT WASHING switched on: ', @@ROWCOUNT);
UPDATE v SET is_active = 1
FROM commercial.charge_code_variant v
JOIN commercial.charge_code c ON c.charge_code_id = v.charge_code_id AND c.deleted_at IS NULL
WHERE c.tenant_id = 'C458E785-33A5-F111-9B0D-00919E4766D5' AND c.charge_code = 'WASHING'
  AND v.deleted_at IS NULL AND v.is_active = 0 AND v.payment_term_code = 'CREDIT';
PRINT CONCAT('>> SCT WASHING variants switched on: ', @@ROWCOUNT);

INSERT INTO commercial.charge_code_variant (tenant_id, charge_code_id, bill_to, payment_term_code, tax_code_id, withholding_tax_code_id, credit_term_days)
SELECT cc.tenant_id, cc.charge_code_id, 'LINE', 'CREDIT', vat.tax_code_id, wht.tax_code_id, 30
FROM commercial.charge_code cc
JOIN @codes c ON c.charge_code = cc.charge_code
JOIN @tenants tn ON tn.tenant_id = cc.tenant_id
OUTER APPLY (SELECT TOP 1 t.tax_code_id FROM commercial.tax_code t
             WHERE t.tenant_id = cc.tenant_id AND t.tax_code = 'VAT7' AND t.deleted_at IS NULL AND t.is_active = 1) vat
OUTER APPLY (SELECT TOP 1 t.tax_code_id FROM commercial.tax_code t
             WHERE t.tenant_id = cc.tenant_id AND t.tax_code = 'WHT3' AND t.deleted_at IS NULL AND t.is_active = 1) wht
WHERE cc.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM commercial.charge_code_variant v
                  WHERE v.tenant_id = cc.tenant_id AND v.deleted_at IS NULL AND v.charge_code_id = cc.charge_code_id AND v.payment_term_code = 'CREDIT');
PRINT CONCAT('>> repair charge code variants added: ', @@ROWCOUNT);

IF EXISTS (SELECT 1 FROM @tenants tn WHERE NOT EXISTS (SELECT 1 FROM commercial.tax_code t WHERE t.tenant_id = tn.tenant_id AND t.tax_code = 'VAT7' AND t.deleted_at IS NULL))
    PRINT '>> WARNING: a tenant has no VAT7 tax code: its new variants carry no VAT. Seed the tax codes and fix the variants.';
GO

EXEC dbo.usp_record_script '83_repair_charge_codes.sql', N'Repair charge codes REPAIR / WASHING / PTI / EMERGENCY + LINE CREDIT variants (R7, owner 2026-12-01)';
GO
PRINT '83_repair_charge_codes.sql completed.';
GO
