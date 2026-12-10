-- ============================================================
-- GECKO NOTIFICATION — SOURCE MODULE MNR BECOMES REPAIR
-- Script: 09_module_rename/notification_source_repair.sql (REPAIR_RUN 054), with
-- gecko_identity 62 and gecko_master 81 (owner 2026-11-26). lookup.event_type may name
-- REPAIR as its source module instead of MNR; no row used MNR.
-- Idempotent.
-- ============================================================

USE gecko_notification;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_event_type_module' AND parent_object_id = OBJECT_ID('lookup.event_type'))
    ALTER TABLE lookup.event_type DROP CONSTRAINT ck_event_type_module;
GO
UPDATE lookup.event_type SET source_module = 'REPAIR' WHERE source_module = 'MNR';
UPDATE core.notification_event SET source_module = 'REPAIR' WHERE source_module = 'MNR';
ALTER TABLE lookup.event_type WITH CHECK ADD CONSTRAINT ck_event_type_module
    CHECK (source_module IN ('TOS', 'EDI', 'TRUCKING', 'FLEET', 'REPAIR', 'MOBILE', 'SYSTEM'));
GO
