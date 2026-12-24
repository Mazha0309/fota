-- Optional log files for hunter QSOs, stored in D1 (BLOB, <= 1 MB).
ALTER TABLE hunter_qsos ADD COLUMN log_file_name TEXT;
ALTER TABLE hunter_qsos ADD COLUMN log_file_size INTEGER;

CREATE TABLE IF NOT EXISTS hunter_logs (
  hunter_qso_id INTEGER PRIMARY KEY,
  content BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
