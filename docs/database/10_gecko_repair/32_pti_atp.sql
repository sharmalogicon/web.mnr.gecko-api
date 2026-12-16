/* REPAIR_RUN 071 (batch 8, C4, owner 2026-12-05): a PTI may be of level ATP (the ATP inspection of a reefer); its completion writes the
   unit's ATP unit_test row (source PTI_JOB, already allowed by ck_unit_test__source_type). Widens ck_pti_job__level only.
   Additive and re-runnable: the check is replaced only while it does not yet allow ATP. gecko_repair, LOCAL first. */
SET XACT_ABORT ON;
SET NOCOUNT ON;
BEGIN TRANSACTION;

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
                WHERE name = N'ck_pti_job__level' AND parent_object_id = OBJECT_ID(N'reefer.pti_job') AND definition LIKE N'%''ATP''%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_pti_job__level' AND parent_object_id = OBJECT_ID(N'reefer.pti_job'))
        ALTER TABLE reefer.pti_job DROP CONSTRAINT ck_pti_job__level;
    ALTER TABLE reefer.pti_job WITH CHECK ADD CONSTRAINT ck_pti_job__level
        CHECK (pti_level IN ('PTI_1', 'PTI_2', 'PTI_3', 'FULL', 'SHORT', 'ATP'));
    PRINT 'ck_pti_job__level now allows ATP';
END

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
                WHERE name = N'ck_pti_job__level' AND parent_object_id = OBJECT_ID(N'reefer.pti_job') AND definition LIKE N'%''ATP''%')
    THROW 50311, 'ck_pti_job__level does not allow ATP.', 1;

COMMIT;
PRINT 'REPAIR_RUN 071 completed';
