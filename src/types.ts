export interface User {
  id: number;
  callsign: string;
  display_name: string;
  email: string | null;
  role: 'user' | 'admin';
  created_at: number;
}

export interface Spot {
  id: number;
  user_id: number;
  callsign: string;
  ref: string;
  freq_khz: number;
  mode: string;
  comment: string | null;
  outfit_color: string | null;
  spotted_at: number;
  expires_at: number;
  remaining_minutes: number;
  mine: boolean;
}

export interface Site {
  id: number;
  ref: string;
  type: 'PARK' | 'SUMMIT' | 'WATER' | 'STREET' | 'BALCONY';
  name: string;
  country: string;
  lat: number | null;
  lng: number | null;
  notes: string | null;
  created_by: number | null;
  created_at: number;
  creator_callsign?: string | null;
}

export interface Activation {
  id: number;
  callsign: string;
  site_ref: string;
  site_type: string;
  qso_count: number;
  color_qsos: number;
  band: string | null;
  mode: string | null;
  powered: string;
  attire: string;
  antenna: string;
  base_points: number;
  bonus_points: number;
  total_points: number;
  activated_at: string;
  log_file_name: string | null;
  log_file_size: number | null;
  notes: string | null;
  created_at: number;
}

export interface HunterQso {
  id: number;
  callsign: string;
  site_ref: string;
  activator_callsign: string;
  band: string | null;
  mode: string | null;
  qso_date: string;
  outfit_color: string | null;
  points: number;
  log_file_name: string | null;
  log_file_size: number | null;
  created_at: number;
}

export interface OverviewStats {
  operators: number;
  sites: number;
  active_spots: number;
  activations: number;
  qsos: number;
}

export interface LeaderboardRow {
  rank: number;
  callsign: string;
  display_name: string;
  points: number;
  activation_points: number;
  hunter_points: number;
  activations: number;
  activation_qsos: number;
  hunter_qsos: number;
  qsos: number;
  sites: number;
  tier: string;
}

export interface DashboardData {
  user: User;
  stats: {
    points: number;
    activationPoints: number;
    hunterPoints: number;
    activations: number;
    activationQsos: number;
    hunterQsos: number;
    qsos: number;
    sites: number;
    summits: number;
    waters: number;
    dressedActivations: number;
  };
  tier: { current: string; next: string | null };
}

export interface AdminUser {
  id: number;
  callsign: string;
  display_name: string;
  email: string | null;
  role: 'admin' | 'user';
  created_at: number;
  activations: number;
  spots: number;
  hunter_qsos: number;
}

export interface RulesDoc {
  version: string;
  zh_md: string;
  en_md: string;
  updated_at: number;
}
