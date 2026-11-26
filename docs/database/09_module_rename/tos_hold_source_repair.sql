-- ============================================================
-- GECKO TOS — A HOLD MAY BE PLACED AND RELEASED BY REPAIR
-- Script: 09_module_rename/tos_hold_source_repair.sql (REPAIR_RUN 055)
--
-- Repair P2b-2b (doc 03 §3.2, "Repair -> TOS uses the in-process write contract"):
-- at a depot whose yard runs on Gecko TOS, a hold a Repair user places or releases is
-- written straight into yard.container_hold through ITosRepairOutcome, and says so:
-- source / release_source REPAIR. Widens both CHECKs (additive: every existing value
-- stays allowed). Idempotent.
-- ============================================================

USE gecko_tos;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_container_hold__source' AND parent_object_id = OBJECT_ID('yard.container_hold'))
    ALTER TABLE yard.container_hold DROP CONSTRAINT ck_container_hold__source;
ALTER TABLE yard.container_hold WITH CHECK ADD CONSTRAINT ck_container_hold__source
    CHECK (source IN ('MANUAL', 'EDI', 'AUTO', 'MIGRATED', 'REPAIR'));

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_container_hold__release_source' AND parent_object_id = OBJECT_ID('yard.container_hold'))
    ALTER TABLE yard.container_hold DROP CONSTRAINT ck_container_hold__release_source;
ALTER TABLE yard.container_hold WITH CHECK ADD CONSTRAINT ck_container_hold__release_source
    CHECK (release_source IS NULL OR release_source IN ('MANUAL', 'EDI', 'AUTO', 'MIGRATED', 'REPAIR'));
GO
