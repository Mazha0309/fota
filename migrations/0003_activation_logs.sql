-- Store optional activation log files (ADIF / CSV / TXT, <= 1 MB) in D1 instead of R2.
CREATE TABLE IF NOT EXISTS activation_logs (
  activation_id INTEGER PRIMARY KEY,
  content BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
