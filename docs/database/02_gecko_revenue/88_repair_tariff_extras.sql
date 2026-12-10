-- ============================================================
-- GECKO REVENUE — REPAIR (M&R) TARIFF EXTRAS (PHASE_C #37, owner 2026-12-02)
-- Script: 88_repair_tariff_extras.sql   (after 82_repair_surcharge.sql)
-- Owner:  S05 Commercial & Rating
--
--   tariff.schedule_contact                  the sales person and contacts of a tariff (a CONTRACT mostly): role, name, e-mail, phone,
--                                            the Gecko user when the sales person is one. Not prices: kept on any status.
--   tariff.container_repair_surcharge_library the tenant's surcharge library: the same shape as tariff.container_repair_surcharge without
--                                            a schedule; "picked" into a REPAIR tariff = copied onto it (the tariff keeps its own rows).
--   tariff.container_repair_discount         discounts on a REPAIR CONTRACT: a PERCENT of labour / material / service / total, or an
--                                            AMOUNT per estimate, optional cap and window, billed under its charge code; applied by the
--                                            price check (IContainerRepairRating) after the surcharges.
--
-- Additive: three new tables (RLS predicates ADDED, the policy is never dropped), nothing existing is touched. TOS / Trucking tariffs
-- never read them. Idempotent. Without it: TOS, Trucking and today's REPAIR pricing work as before; only the new routes need it.
-- ============================================================

USE gecko_revenue;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;
GO

IF OBJECT_ID('tariff.container_repair_surcharge') IS NULL
    THROW 50880, '88_repair_tariff_extras: run 82_repair_surcharge.sql first.', 1;
GO

-- @table   tariff.schedule_contact
-- @purpose The sales person and contacts of a tariff (#37).
-- @owner   S05 Commercial & Rating
IF OBJECT_ID('tariff.schedule_contact') IS NULL
BEGIN
    CREATE TABLE tariff.schedule_contact (
        schedule_contact_id     UNIQUEIDENTIFIER    NOT NULL CONSTRAINT df_schedule_contact__id DEFAULT NEWSEQUENTIALID(),
        tenant_id               UNIQUEIDENTIFIER    NOT NULL,
        schedule_id             UNIQUEIDENTIFIER    NOT NULL,   -- ref tariff.schedule
        line_no                 SMALLINT            NOT NULL,
        contact_role            VARCHAR(20)         NOT NULL,   -- SALES_PERSON, CUSTOMER, BILLING, OPERATIONS, OTHER
        user_id                 UNIQUEIDENTIFIER    NULL,       -- ref gecko_identity iam.[user] (a sales person who is a Gecko user)
        name                    NVARCHAR(200)       NOT NULL,
        email                   NVARCHAR(256)       NULL,
        phone                   VARCHAR(30)         NULL,
        notes                   NVARCHAR(300)       NULL,
        created_at              DATETIMEOFFSET(7)   NOT NULL CONSTRAINT df_schedule_contact__created_at DEFAULT (SYSUTCDATETIME() AT TIME ZONE 'UTC'),
        created_by              UNIQUEIDENTIFIER    NULL,
        updated_at              DATETIMEOFFSET(7)   NOT NULL CONSTRAINT df_schedule_contact__updated_at DEFAULT (SYSUTCDATETIME() AT TIME ZONE 'UTC'),
        updated_by              UNIQUEIDENTIFIER    NULL,
        deleted_at              DATETIMEOFFSET(7)   NULL,
        deleted_by              UNIQUEIDENTIFIER    NULL,
        row_version             ROWVERSION          NOT NULL,
        CONSTRAINT pk_schedule_contact PRIMARY KEY CLUSTERED (schedule_contact_id),
        CONSTRAINT ck_schedule_contact__line CHECK (line_no >= 1),
        CONSTRAINT ck_schedule_contact__role CHECK (contact_role IN ('SALES_PERSON','CUSTOMER','BILLING','OPERATIONS','OTHER')),
        CONSTRAINT ck_schedule_contact__name CHECK (LEN(name) >= 1)
    );
    CREATE UNIQUE NONCLUSTERED INDEX uq_schedule_contact__line ON tariff.schedule_contact (tenant_id, schedule_id, line_no) WHERE deleted_at IS NULL;
END
GO

-- @table   tariff.container_repair_surcharge_library
-- @purpose The tenant's M&R surcharge library (#37): picked into a REPAIR tariff by copying.
-- @owner   S05 Commercial & Rating
IF OBJECT_ID('tariff.container_repair_surcharge_library') IS NULL
BEGIN
    CREATE TABLE tariff.container_repair_surcharge_library (
        container_repair_surcharge_library_id UNIQUEIDENTIFIER NOT NULL CONSTRAINT df_cr_surcharge_library__id DEFAULT NEWSEQUENTIALID(),
        tenant_id               UNIQUEIDENTIFIER    NOT NULL,
        surcharge_code          VARCHAR(30)         NOT NULL,   -- unique in the tenant's library
        name                    NVARCHAR(100)       NOT NULL,
        trigger_code            VARCHAR(20)         NOT NULL,
        charge_code_id          UNIQUEIDENTIFIER    NOT NULL,   -- ref gecko_master commercial.charge_code
        charge_code             VARCHAR(15)         NOT NULL,
        equipment_category      VARCHAR(10)         NULL,
        size_ft                 VARCHAR(3)          NULL,
        calc_method             VARCHAR(10)         NOT NULL,   -- PERCENT, FLAT
        percent_base            VARCHAR(10)         NULL,
        percentage              DECIMAL(9,4)        NULL,
        flat_per                VARCHAR(10)         NULL,
        flat_amount             DECIMAL(18,4)       NULL,
        min_amount              DECIMAL(18,4)       NULL,
        max_amount              DECIMAL(18,4)       NULL,
        valid_from              DATE                NULL,
        valid_to                DATE                NULL,
        is_active               BIT                 NOT NULL CONSTRAINT df_cr_surcharge_library__active DEFAULT 1,
        notes                   NVARCHAR(300)       NULL,
        created_at              DATETIMEOFFSET(7)   NOT NULL CONSTRAINT df_cr_surcharge_library__created_at DEFAULT (SYSUTCDATETIME() AT TIME ZONE 'UTC'),
        created_by              UNIQUEIDENTIFIER    NULL,
        updated_at              DATETIMEOFFSET(7)   NOT NULL CONSTRAINT df_cr_surcharge_library__updated_at DEFAULT (SYSUTCDATETIME() AT TIME ZONE 'UTC'),
        updated_by              UNIQUEIDENTIFIER    NULL,
        deleted_at              DATETIMEOFFSET(7)   NULL,
        deleted_by              UNIQUEIDENTIFIER    NULL,
        row_version             ROWVERSION          NOT NULL,
        CONSTRAINT pk_cr_surcharge_library PRIMARY KEY CLUSTERED (container_repair_surcharge_library_id),
        CONSTRAINT ck_cr_surcharge_library__code CHECK (surcharge_code = UPPER(surcharge_code) COLLATE Latin1_General_100_CS_AS AND surcharge_code NOT LIKE '%[^A-Z0-9_]%'),
        CONSTRAINT ck_cr_surcharge_library__trigger CHECK (trigger_code IN ('PEAK_SEASON','HAZMAT','AFTER_HOURS','WEEKEND','HOLIDAY','EMERGENCY','EXPRESS','MANUAL')),
        CONSTRAINT ck_cr_surcharge_library__category CHECK (equipment_category IS NULL OR equipment_category IN ('DRY','REEFER','TANK','FLAT','OPEN_TOP','BULK','VENTILATED','PLATFORM','OTHER')),
        CONSTRAINT ck_cr_surcharge_library__size CHECK (size_ft IS NULL OR size_ft IN ('10','20','40','45','48','53')),
        CONSTRAINT ck_cr_surcharge_library__method CHECK (calc_method IN ('PERCENT','FLAT')),
        CONSTRAINT ck_cr_surcharge_library__percent CHECK (calc_method <> 'PERCENT'
            OR (percentage IS NOT NULL AND percentage > 0 AND percentage <= 100
                AND percent_base IS NOT NULL AND percent_base IN ('LABOUR','MATERIAL','SERVICE','TOTAL')
                AND flat_amount IS NULL AND flat_per IS NULL)),
        CONSTRAINT ck_cr_surcharge_library__flat CHECK (calc_method <> 'FLAT'
            OR (flat_amount IS NOT NULL AND flat_amount > 0
                AND flat_per IS NOT NULL AND flat_per IN ('ESTIMATE','LINE')
                AND percentage IS NULL AND percent_base IS NULL)),
        CONSTRAINT ck_cr_surcharge_library__limits CHECK ((min_amount IS NULL OR min_amount >= 0) AND (max_amount IS NULL OR max_amount > 0)
            AND (min_amount IS NULL OR max_amount IS NULL OR max_amount >= min_amount)),
        CONSTRAINT ck_cr_surcharge_library__window CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from),
        CONSTRAINT ck_cr_surcharge_library__season CHECK (trigger_code <> 'PEAK_SEASON' OR (valid_from IS NOT NULL AND valid_to IS NOT NULL))
    );
    CREATE UNIQUE NONCLUSTERED INDEX uq_cr_surcharge_library__code ON tariff.container_repair_surcharge_library (tenant_id, surcharge_code) WHERE deleted_at IS NULL;
END
GO

-- @table   tariff.container_repair_discount
-- @purpose A discount on a REPAIR CONTRACT (#37): PERCENT of a base or an AMOUNT per estimate, optional cap and window.
-- @owner   S05 Commercial & Rating
IF OBJECT_ID('tariff.container_repair_discount') IS NULL
BEGIN
    CREATE TABLE tariff.container_repair_discount (
        container_repair_discount_id UNIQUEIDENTIFIER NOT NULL CONSTRAINT df_container_repair_discount__id DEFAULT NEWSEQUENTIALID(),
        tenant_id               UNIQUEIDENTIFIER    NOT NULL,
        schedule_id             UNIQUEIDENTIFIER    NOT NULL,   -- ref tariff.schedule (module REPAIR, type CONTRACT)
        line_no                 SMALLINT            NOT NULL,
        discount_code           VARCHAR(30)         NOT NULL,   -- unique on the schedule
        name                    NVARCHAR(100)       NOT NULL,
        charge_code_id          UNIQUEIDENTIFIER    NOT NULL,   -- ref gecko_master commercial.charge_code: what the discount bills as
        charge_code             VARCHAR(15)         NOT NULL,
        calc_method             VARCHAR(10)         NOT NULL,   -- PERCENT, AMOUNT
        percent_base            VARCHAR(10)         NULL,       -- PERCENT: LABOUR, MATERIAL, SERVICE, TOTAL (of the priced lines)
        percentage              DECIMAL(9,4)        NULL,       -- PERCENT: 0 < x <= 100
        amount                  DECIMAL(18,4)       NULL,       -- AMOUNT: per estimate, in the schedule currency
        max_amount              DECIMAL(18,4)       NULL,       -- cap of one application
        valid_from              DATE                NULL,
        valid_to                DATE                NULL,
        is_active               BIT                 NOT NULL CONSTRAINT df_container_repair_discount__active DEFAULT 1,
        notes                   NVARCHAR(300)       NULL,
        created_at              DATETIMEOFFSET(7)   NOT NULL CONSTRAINT df_container_repair_discount__created_at DEFAULT (SYSUTCDATETIME() AT TIME ZONE 'UTC'),
        created_by              UNIQUEIDENTIFIER    NULL,
        updated_at              DATETIMEOFFSET(7)   NOT NULL CONSTRAINT df_container_repair_discount__updated_at DEFAULT (SYSUTCDATETIME() AT TIME ZONE 'UTC'),
        updated_by              UNIQUEIDENTIFIER    NULL,
        deleted_at              DATETIMEOFFSET(7)   NULL,
        deleted_by              UNIQUEIDENTIFIER    NULL,
        row_version             ROWVERSION          NOT NULL,
        CONSTRAINT pk_container_repair_discount PRIMARY KEY CLUSTERED (container_repair_discount_id),
        CONSTRAINT ck_container_repair_discount__line CHECK (line_no >= 1),
        CONSTRAINT ck_container_repair_discount__code CHECK (discount_code = UPPER(discount_code) COLLATE Latin1_General_100_CS_AS AND discount_code NOT LIKE '%[^A-Z0-9_]%'),
        CONSTRAINT ck_container_repair_discount__method CHECK (calc_method IN ('PERCENT','AMOUNT')),
        CONSTRAINT ck_container_repair_discount__percent CHECK (calc_method <> 'PERCENT'
            OR (percentage IS NOT NULL AND percentage > 0 AND percentage <= 100
                AND percent_base IS NOT NULL AND percent_base IN ('LABOUR','MATERIAL','SERVICE','TOTAL') AND amount IS NULL)),
        CONSTRAINT ck_container_repair_discount__amount CHECK (calc_method <> 'AMOUNT'
            OR (amount IS NOT NULL AND amount > 0 AND percentage IS NULL AND percent_base IS NULL)),
        CONSTRAINT ck_container_repair_discount__cap CHECK (max_amount IS NULL OR max_amount > 0),
        CONSTRAINT ck_container_repair_discount__window CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from)
    );
    CREATE UNIQUE NONCLUSTERED INDEX uq_container_repair_discount__line ON tariff.container_repair_discount (tenant_id, schedule_id, line_no) WHERE deleted_at IS NULL;
    CREATE UNIQUE NONCLUSTERED INDEX uq_container_repair_discount__code ON tariff.container_repair_discount (tenant_id, schedule_id, discount_code) WHERE deleted_at IS NULL;
END
GO

-- RLS: predicates are ADDED, the policy is never dropped (dynamic SQL: compiled only when the predicates are missing).
IF NOT EXISTS (SELECT 1 FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('tariff.schedule_contact'))
    EXEC (N'ALTER SECURITY POLICY dbo.tenant_isolation_policy
        ADD FILTER PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON tariff.schedule_contact,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON tariff.schedule_contact AFTER INSERT,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON tariff.schedule_contact AFTER UPDATE;');
GO
IF NOT EXISTS (SELECT 1 FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('tariff.container_repair_surcharge_library'))
    EXEC (N'ALTER SECURITY POLICY dbo.tenant_isolation_policy
        ADD FILTER PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON tariff.container_repair_surcharge_library,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON tariff.container_repair_surcharge_library AFTER INSERT,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON tariff.container_repair_surcharge_library AFTER UPDATE;');
GO
IF NOT EXISTS (SELECT 1 FROM sys.security_predicates WHERE target_object_id = OBJECT_ID('tariff.container_repair_discount'))
    EXEC (N'ALTER SECURITY POLICY dbo.tenant_isolation_policy
        ADD FILTER PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON tariff.container_repair_discount,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON tariff.container_repair_discount AFTER INSERT,
        ADD BLOCK PREDICATE dbo.fn_tenant_security_predicate(tenant_id) ON tariff.container_repair_discount AFTER UPDATE;');
GO

IF (SELECT COUNT(*) FROM sys.security_predicates WHERE target_object_id IN
        (OBJECT_ID('tariff.schedule_contact'), OBJECT_ID('tariff.container_repair_surcharge_library'), OBJECT_ID('tariff.container_repair_discount'))) <> 9
    THROW 50881, '88_repair_tariff_extras: the RLS predicates are not complete.', 1;

IF OBJECT_ID('dbo.usp_record_script') IS NOT NULL
    EXEC dbo.usp_record_script '88_repair_tariff_extras.sql', N'PHASE_C #37: tariff.schedule_contact, tariff.container_repair_surcharge_library, tariff.container_repair_discount (RLS added).';
PRINT '>> 88_repair_tariff_extras.sql completed.';
GO
