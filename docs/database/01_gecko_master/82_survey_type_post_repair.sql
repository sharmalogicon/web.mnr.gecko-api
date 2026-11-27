-- ============================================================
-- GECKO MASTER DATA — SURVEY TYPE POST_REPAIR (Repair P8)
-- Script: 82_survey_type_post_repair.sql
--
-- A work order's quality check passes on a post-repair survey (gecko_repair
-- work.qc_check.post_repair_survey_id, ck_qc_check__pass). SURVEY_TYPE (seeded by
-- master 12) had no value for it: adds POST_REPAIR as a global value.
--
-- Idempotent. Safe to re-run. Run as sysadmin (lookup.* is read-only to both
-- application logins).
-- ============================================================

USE gecko_master;
GO

SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
GO

IF NOT EXISTS (SELECT 1 FROM lookup.code_list_category WHERE category_code = 'SURVEY_TYPE')
    THROW 50820, 'SURVEY_TYPE code list is missing (master 12 first).', 1;
GO

MERGE lookup.code_list_value AS t
USING (VALUES
    ('SURVEY_TYPE', 'POST_REPAIR', N'Post-repair survey (quality check of a work order)', NULL,
        ISNULL((SELECT MAX(sort_order) FROM lookup.code_list_value WHERE category_code = 'SURVEY_TYPE' AND code <> 'POST_REPAIR'), 0) + 10)
) AS s (category_code, code, description_en, iso_code, sort_order)
   ON t.category_code = s.category_code AND t.code = s.code
WHEN MATCHED THEN UPDATE SET description_en = s.description_en, is_active = 1
WHEN NOT MATCHED THEN
    INSERT (category_code, code, description_en, iso_code, sort_order)
    VALUES (s.category_code, s.code, s.description_en, s.iso_code, s.sort_order);
PRINT CONCAT('>> SURVEY_TYPE POST_REPAIR merged: ', @@ROWCOUNT);
GO

EXEC dbo.usp_record_script '82_survey_type_post_repair.sql', N'Repair P8: SURVEY_TYPE POST_REPAIR (work-order quality check)';
GO

PRINT '>> 82_survey_type_post_repair.sql completed.';
GO
