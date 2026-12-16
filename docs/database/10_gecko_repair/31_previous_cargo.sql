-- ============================================================
-- GECKO REPAIR — PREVIOUS CARGO OF A TANK ON THE SURVEY AND THE UNIT (C6, batch 8, owner 2026-12-05)   DRAFT, run number 070
-- Database: gecko_repair. Additive: nullable columns and CHECKs on them only; no row is changed. Re-runnable.
--
-- A survey records the tank's previous cargo (UN number, name, cleaning-relevant flags: hazardous, food grade); the unit keeps the latest
-- one, and a cleaning job of the box shows it (and starts from it). No billing change.
--   survey.survey      + prev_cargo_un_no, prev_cargo_name, prev_cargo_hazardous, prev_cargo_food_grade
--   unit.unit_profile  + the same + prev_cargo_recorded_at
-- (clean.cleaning_job has prev_cargo_un_no / prev_cargo_name / prev_cargo_hazardous already; the food-grade flag is added there too.)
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

IF COL_LENGTH('survey.survey', 'prev_cargo_un_no') IS NULL ALTER TABLE survey.survey ADD prev_cargo_un_no CHAR(4) NULL;
IF COL_LENGTH('survey.survey', 'prev_cargo_name') IS NULL ALTER TABLE survey.survey ADD prev_cargo_name NVARCHAR(200) NULL;
IF COL_LENGTH('survey.survey', 'prev_cargo_hazardous') IS NULL ALTER TABLE survey.survey ADD prev_cargo_hazardous BIT NULL;
IF COL_LENGTH('survey.survey', 'prev_cargo_food_grade') IS NULL ALTER TABLE survey.survey ADD prev_cargo_food_grade BIT NULL;
GO
IF OBJECT_ID('survey.ck_survey__prev_cargo_un_no', 'C') IS NULL
    ALTER TABLE survey.survey WITH CHECK ADD CONSTRAINT ck_survey__prev_cargo_un_no
        CHECK (prev_cargo_un_no IS NULL OR prev_cargo_un_no NOT LIKE '%[^0-9]%');
GO

IF COL_LENGTH('unit.unit_profile', 'prev_cargo_un_no') IS NULL ALTER TABLE unit.unit_profile ADD prev_cargo_un_no CHAR(4) NULL;
IF COL_LENGTH('unit.unit_profile', 'prev_cargo_name') IS NULL ALTER TABLE unit.unit_profile ADD prev_cargo_name NVARCHAR(200) NULL;
IF COL_LENGTH('unit.unit_profile', 'prev_cargo_hazardous') IS NULL ALTER TABLE unit.unit_profile ADD prev_cargo_hazardous BIT NULL;
IF COL_LENGTH('unit.unit_profile', 'prev_cargo_food_grade') IS NULL ALTER TABLE unit.unit_profile ADD prev_cargo_food_grade BIT NULL;
IF COL_LENGTH('unit.unit_profile', 'prev_cargo_recorded_at') IS NULL ALTER TABLE unit.unit_profile ADD prev_cargo_recorded_at DATETIMEOFFSET(3) NULL;
GO
IF OBJECT_ID('unit.ck_unit_profile__prev_cargo_un_no', 'C') IS NULL
    ALTER TABLE unit.unit_profile WITH CHECK ADD CONSTRAINT ck_unit_profile__prev_cargo_un_no
        CHECK (prev_cargo_un_no IS NULL OR prev_cargo_un_no NOT LIKE '%[^0-9]%');
GO

IF COL_LENGTH('clean.cleaning_job', 'prev_cargo_food_grade') IS NULL ALTER TABLE clean.cleaning_job ADD prev_cargo_food_grade BIT NULL;
GO

IF COL_LENGTH('survey.survey', 'prev_cargo_food_grade') IS NULL OR COL_LENGTH('unit.unit_profile', 'prev_cargo_recorded_at') IS NULL
   OR COL_LENGTH('clean.cleaning_job', 'prev_cargo_food_grade') IS NULL
    THROW 50311, '31_previous_cargo: a column is missing.', 1;
PRINT '>> gecko_repair 31_previous_cargo completed.';
GO
