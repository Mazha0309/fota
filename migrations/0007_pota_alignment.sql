-- POTA-alignment: P2P / auto-credit columns for hunter QSOs, scheduled activations.
ALTER TABLE hunter_qsos ADD COLUMN p2p INTEGER NOT NULL DEFAULT 0;
ALTER TABLE hunter_qsos ADD COLUMN p2p_ref TEXT;
ALTER TABLE hunter_qsos ADD COLUMN source TEXT NOT NULL DEFAULT 'self';
ALTER TABLE hunter_qsos ADD COLUMN source_activation_id INTEGER;
ALTER TABLE hunter_qsos ADD COLUMN log_file_key TEXT;

CREATE INDEX IF NOT EXISTS idx_hunter_user ON hunter_qsos(user_id);
CREATE INDEX IF NOT EXISTS idx_activations_user_site_date ON activations(user_id, site_ref, activated_at);

CREATE TABLE IF NOT EXISTS scheduled_activations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  callsign TEXT NOT NULL,
  site_ref TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 120,
  band TEXT,
  mode TEXT,
  comment TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_schedule_starts ON scheduled_activations(starts_at);
