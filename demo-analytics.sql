CREATE TABLE IF NOT EXISTS lite_demo_sessions (
  id TEXT PRIMARY KEY,
  opened_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  active_seconds INTEGER NOT NULL DEFAULT 0 CHECK(active_seconds BETWEEN 0 AND 7200)
);
CREATE INDEX IF NOT EXISTS lite_demo_sessions_opened ON lite_demo_sessions(opened_at);
CREATE TABLE IF NOT EXISTS lite_demo_feedback (
  session_id TEXT PRIMARY KEY REFERENCES lite_demo_sessions(id),
  submitted_at INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '' CHECK(length(comment)<=600)
);
CREATE VIEW IF NOT EXISTS lite_demo_daily AS
SELECT date(s.opened_at,'unixepoch') AS day_utc, count(*) AS demo_opens,
       sum(CASE WHEN s.active_seconds>0 THEN 1 ELSE 0 END) AS active_sessions,
       round(avg(NULLIF(s.active_seconds, 0)),1) AS avg_active_seconds,
       sum(s.active_seconds) AS total_active_seconds,
       count(f.session_id) AS feedback_count, round(avg(f.rating),2) AS avg_rating
FROM lite_demo_sessions s LEFT JOIN lite_demo_feedback f ON f.session_id=s.id
GROUP BY day_utc;
