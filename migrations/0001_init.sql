PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  callsign TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  email TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('PARK', 'SUMMIT', 'WATER', 'STREET', 'BALCONY')),
  name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'CN',
  lat REAL,
  lng REAL,
  notes TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sites_country ON sites(country);
CREATE INDEX IF NOT EXISTS idx_sites_type ON sites(type);

CREATE TABLE IF NOT EXISTS spots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  callsign TEXT NOT NULL,
  ref TEXT NOT NULL,
  freq_khz INTEGER NOT NULL,
  mode TEXT NOT NULL,
  comment TEXT,
  outfit_color TEXT,
  spotted_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_spots_expires ON spots(expires_at);
CREATE INDEX IF NOT EXISTS idx_spots_time ON spots(spotted_at DESC);

CREATE TABLE IF NOT EXISTS activations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  callsign TEXT NOT NULL,
  site_ref TEXT NOT NULL,
  site_type TEXT NOT NULL,
  qso_count INTEGER NOT NULL,
  color_qsos INTEGER NOT NULL DEFAULT 0,
  band TEXT,
  mode TEXT,
  powered TEXT NOT NULL DEFAULT 'portable',
  attire TEXT NOT NULL DEFAULT 'casual',
  antenna TEXT NOT NULL DEFAULT 'commercial',
  base_points INTEGER NOT NULL,
  bonus_points INTEGER NOT NULL,
  total_points INTEGER NOT NULL,
  activated_at TEXT NOT NULL,
  log_file_key TEXT,
  log_file_name TEXT,
  log_file_size INTEGER,
  notes TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activations_user ON activations(user_id);
CREATE INDEX IF NOT EXISTS idx_activations_created ON activations(created_at DESC);

CREATE TABLE IF NOT EXISTS hunter_qsos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  callsign TEXT NOT NULL,
  site_ref TEXT NOT NULL,
  activator_callsign TEXT NOT NULL,
  band TEXT,
  mode TEXT,
  qso_date TEXT NOT NULL,
  outfit_color TEXT,
  points INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_hunter_user ON hunter_qsos(user_id);

CREATE TABLE IF NOT EXISTS rules (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  zh_md TEXT NOT NULL,
  en_md TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
