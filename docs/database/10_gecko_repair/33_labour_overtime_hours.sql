/* REPAIR_RUN 077 (G-M13-02, 2026-12-21): a labour entry keeps its OVERTIME share as hours, so the entry can say "OT" and how much.
   Until now only the blended cost_rate was stored (A7: the overtime part costs the trade's ot_cost_per_hour).
   work.wo_labour.ot_hours: 0 .. hours (a REVERSAL carries the negative of the entry it reverses: hours .. 0).
   Existing rows: worked out from the blended rate against the rate row used, where that rate has an overtime price; else 0.
   Additive and re-runnable. gecko_repair, LOCAL first. Run as the admin (the table is append-only for gecko_app / gecko_system). */
SET XACT_ABORT ON;
SET NOCOUNT ON;
BEGIN TRANSACTION;

IF COL_LENGTH(N'work.wo_labour', N'ot_hours') IS NULL
BEGIN
    ALTER TABLE work.wo_labour ADD ot_hours DECIMAL(9,2) NOT NULL CONSTRAINT df_wo_labour__ot_hours DEFAULT (0);
    PRINT 'work.wo_labour.ot_hours added';
END
GO

-- Backfill (only rows still at 0 whose blended rate is above the normal rate of the rate row used).
UPDATE l
   SET ot_hours = CAST(ROUND(l.hours * (l.cost_rate - r.cost_per_hour) / (r.ot_cost_per_hour - r.cost_per_hour), 2) AS DECIMAL(9,2))
  FROM work.wo_labour l
  JOIN config.labor_cost_rate r ON r.labor_cost_rate_id = l.labor_cost_rate_id
 WHERE l.ot_hours = 0 AND l.entry_kind <> 'REVERSAL'
   AND r.ot_cost_per_hour > r.cost_per_hour AND l.cost_rate > r.cost_per_hour;

UPDATE v
   SET ot_hours = -o.ot_hours
  FROM work.wo_labour v
  JOIN work.wo_labour o ON o.wo_labour_id = v.reverses_wo_labour_id
 WHERE v.entry_kind = 'REVERSAL' AND v.ot_hours = 0 AND o.ot_hours <> 0;

-- Clamp any rounding past the entry's own hours.
UPDATE work.wo_labour SET ot_hours = hours
 WHERE (hours > 0 AND ot_hours > hours) OR (hours < 0 AND ot_hours < hours);
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_wo_labour__ot_hours' AND parent_object_id = OBJECT_ID(N'work.wo_labour'))
BEGIN
    ALTER TABLE work.wo_labour WITH CHECK ADD CONSTRAINT ck_wo_labour__ot_hours
        CHECK ((hours > 0 AND ot_hours >= 0 AND ot_hours <= hours) OR (hours < 0 AND ot_hours <= 0 AND ot_hours >= hours));
    PRINT 'ck_wo_labour__ot_hours added';
END

IF COL_LENGTH(N'work.wo_labour', N'ot_hours') IS NULL
    THROW 50312, 'work.wo_labour.ot_hours missing.', 1;

COMMIT;
PRINT 'REPAIR_RUN 077 completed';
