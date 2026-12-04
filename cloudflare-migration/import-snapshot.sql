-- Snapshot 2026-12-04 22:57 CET. Test database only. Refresh before production cutover.
-- Run once on empty database after schema.sql; do not apply to a live counter.
INSERT INTO daily(date,visits,pageviews) VALUES
('2026-12-04',77,81),
('2026-12-03',50,54),
('2026-12-02',74,88),
('2026-12-01',72,77),
('2026-11-30',30,35),
('2026-11-29',18,18),
('2026-11-28',9,10),
('2026-11-27',5,5),
('2026-11-26',9,9),
('2026-11-25',13,13),
('2026-11-24',13,15),
('2026-11-23',12,12),
('2026-11-22',15,18),
('2026-11-21',19,19),
('2026-11-20',10,10),
('2026-11-19',17,17),
('2026-11-18',14,14);
INSERT INTO migration_baseline(id,visits,pageviews) VALUES(1,260,283);
-- Historical page breakdown unavailable. November 17 excluded from daily detail because screenshot obscures pageviews.
