import { Hono } from 'hono';
import { TIERS, tierFor } from '../../shared/scoring';
import type { AppEnv } from '../types';

interface LeaderRow {
  id: number;
  callsign: string;
  display_name: string;
  role: string;
  activations: number;
  activation_qsos: number;
  activation_points: number;
  sites: number;
  summits: number;
  waters: number;
  hunter_qsos: number;
  hunter_points: number;
}

const app = new Hono<AppEnv>();

app.get('/', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.callsign, u.display_name, u.role,
            COALESCE(a.activations, 0) AS activations,
            COALESCE(a.qsos, 0) AS activation_qsos,
            COALESCE(a.points, 0) AS activation_points,
            COALESCE(a.sites, 0) AS sites,
            COALESCE(a.summits, 0) AS summits,
            COALESCE(a.waters, 0) AS waters,
            COALESCE(h.qsos, 0) AS hunter_qsos,
            COALESCE(h.points, 0) AS hunter_points
     FROM users u
     LEFT JOIN (
       SELECT user_id, COUNT(*) AS activations, SUM(qso_count) AS qsos, SUM(total_points) AS points,
              COUNT(DISTINCT site_ref) AS sites,
              COUNT(DISTINCT CASE WHEN site_type = 'SUMMIT' THEN site_ref END) AS summits,
              COUNT(DISTINCT CASE WHEN site_type = 'WATER' THEN site_ref END) AS waters
       FROM activations GROUP BY user_id
     ) a ON a.user_id = u.id
     LEFT JOIN (
       SELECT user_id, COUNT(*) AS qsos, SUM(points) AS points FROM hunter_qsos GROUP BY user_id
     ) h ON h.user_id = u.id
     ORDER BY (COALESCE(a.points, 0) + COALESCE(h.points, 0)) DESC,
              (COALESCE(a.qsos, 0) + COALESCE(h.qsos, 0)) DESC,
              u.callsign ASC
     LIMIT 50`,
  ).all<LeaderRow>();

  const leaderboard = rows.results.map((row, index) => {
    const points = row.activation_points + row.hunter_points;
    const { current } = tierFor({
      points,
      sites: row.sites,
      summits: row.summits,
      waters: row.waters,
    });
    return {
      rank: index + 1,
      callsign: row.callsign,
      display_name: row.display_name,
      points,
      activation_points: row.activation_points,
      hunter_points: row.hunter_points,
      activations: row.activations,
      activation_qsos: row.activation_qsos,
      hunter_qsos: row.hunter_qsos,
      qsos: row.activation_qsos + row.hunter_qsos,
      sites: row.sites,
      tier: current >= 0 ? TIERS[current].key : 'none',
    };
  });
  return c.json({ leaderboard });
});

export default app;
