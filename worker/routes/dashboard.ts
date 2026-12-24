import { Hono } from 'hono';
import { TIERS, tierFor } from '../../shared/scoring';
import { requireAuth } from '../auth';
import type { AppEnv } from '../types';

const app = new Hono<AppEnv>();

app.get('/', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return new Response('Unauthorized', { status: 401 });
  const [act, hunt] = await Promise.all([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS activations,
              COALESCE(SUM(qso_count), 0) AS qsos,
              COALESCE(SUM(total_points), 0) AS points,
              COUNT(DISTINCT site_ref) AS sites,
              COUNT(DISTINCT CASE WHEN site_type = 'SUMMIT' THEN site_ref END) AS summits,
              COUNT(DISTINCT CASE WHEN site_type = 'WATER' THEN site_ref END) AS waters,
              COALESCE(SUM(CASE WHEN attire = 'non_everyday' THEN 1 ELSE 0 END), 0) AS dressed
       FROM activations WHERE user_id = ?`,
    )
      .bind(user.id)
      .first<{
        activations: number;
        qsos: number;
        points: number;
        sites: number;
        summits: number;
        waters: number;
        dressed: number;
      }>(),
    c.env.DB.prepare(
      'SELECT COUNT(*) AS qsos, COALESCE(SUM(points), 0) AS points FROM hunter_qsos WHERE user_id = ?',
    )
      .bind(user.id)
      .first<{ qsos: number; points: number }>(),
  ]);

  const activationPoints = act?.points ?? 0;
  const hunterPoints = hunt?.points ?? 0;
  const stats = {
    points: activationPoints + hunterPoints,
    activationPoints,
    hunterPoints,
    activations: act?.activations ?? 0,
    activationQsos: act?.qsos ?? 0,
    hunterQsos: hunt?.qsos ?? 0,
    qsos: (act?.qsos ?? 0) + (hunt?.qsos ?? 0),
    sites: act?.sites ?? 0,
    summits: act?.summits ?? 0,
    waters: act?.waters ?? 0,
    dressedActivations: act?.dressed ?? 0,
  };
  const { current, next } = tierFor({
    points: stats.points,
    sites: stats.sites,
    summits: stats.summits,
    waters: stats.waters,
  });

  return c.json({
    user,
    stats,
    tier: {
      current: current >= 0 ? TIERS[current].key : 'none',
      next: next !== null ? TIERS[next].key : null,
    },
  });
});

export default app;
