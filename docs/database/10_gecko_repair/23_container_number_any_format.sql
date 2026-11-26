-- ============================================================
-- GECKO REPAIR (M&R) — A CONTAINER NUMBER NEED NOT BE ISO 6346
-- Script: 23_container_number_any_format.sql
--
-- Owner 2026-11-26: Repair accepts the same container numbers as TOS (gecko_tos 28,
-- gecko_master 32, owner 2026-10-08: "some containers don't follow ISO container
-- specs" — ANVY6399011, PLD9256601, RBI051, 4043535 ...): 4–11 letters or digits,
-- upper case, no spaces. The check digit is not looked at.
--
-- The source scripts (03, 05, 08, 09, 12, 17, 18, 19) already create the relaxed
-- CHECKs; this script brings a database built before the change to the same rule.
-- Idempotent: each constraint is dropped and re-created with the relaxed rule.
-- Column widths stay 11.
-- ============================================================

USE gecko_repair;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

DECLARE @any NVARCHAR(400) = N'(LEN([container_no]) BETWEEN 4 AND 11 AND [container_no] NOT LIKE ''%[^A-Z0-9]%'' COLLATE Latin1_General_BIN)';

DECLARE @t TABLE (tbl SYSNAME, ck SYSNAME, nullable BIT);
INSERT @t VALUES
    (N'unit.unit_profile',      N'ck_unit_profile__container_no',    0),
    (N'intake.equipment_visit', N'ck_equipment_visit__container_no', 0),
    (N'mcase.repair_case',      N'ck_repair_case__container_no',     0),
    (N'survey.survey',          N'ck_survey__container_no',          0),
    (N'est.estimate',           N'ck_estimate__container_no',        0),
    (N'work.work_order',        N'ck_work_order__container_no',      0),
    (N'work.write_back',        N'ck_write_back__container_no',      0),
    (N'clean.cleaning_job',     N'ck_cleaning_job__container_no',    0),
    (N'reefer.pti_job',         N'ck_pti_job__container_no',         0),
    (N'mods.modification',      N'ck_modification__container_no',    0),
    (N'incident.incident',      N'ck_incident__container_no',        1);

DECLARE @tbl SYSNAME, @ck SYSNAME, @nullable BIT, @sql NVARCHAR(MAX);
DECLARE c CURSOR LOCAL FAST_FORWARD FOR SELECT tbl, ck, nullable FROM @t;
OPEN c;
FETCH NEXT FROM c INTO @tbl, @ck, @nullable;
WHILE @@FETCH_STATUS = 0
BEGIN
    IF OBJECT_ID(@tbl) IS NOT NULL
    BEGIN
        IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = @ck AND parent_object_id = OBJECT_ID(@tbl))
        BEGIN
            SET @sql = N'ALTER TABLE ' + @tbl + N' DROP CONSTRAINT ' + QUOTENAME(@ck) + N';';
            EXEC sp_executesql @sql;
        END
        SET @sql = N'ALTER TABLE ' + @tbl + N' WITH CHECK ADD CONSTRAINT ' + QUOTENAME(@ck) + N' CHECK ('
                 + CASE WHEN @nullable = 1 THEN N'[container_no] IS NULL OR ' ELSE N'' END + @any + N');';
        EXEC sp_executesql @sql;
        PRINT N'  ' + @tbl + N'.' + @ck + N' -> 4-11 letters or digits';
    END
    FETCH NEXT FROM c INTO @tbl, @ck, @nullable;
END
CLOSE c;
DEALLOCATE c;

-- Nothing ISO-shaped may be left.
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE definition LIKE N'%\[A-Z\]\[A-Z\]\[A-Z\]\[A-Z\]\[0-9\]%' ESCAPE N'\')
    THROW 50380, 'A container_no CHECK still requires the ISO 6346 shape.', 1;
GO
