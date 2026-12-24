import { Hono } from 'hono';
import { TIERS, tierFor } from '../../shared/scoring';
import { ACHIEVEMENT_DEFS, type AchievementGroup } from '../../shared/achievements';
import { requireAuth } from '../auth';
import type { AppEnv } from '../types';

const app = new Hono<AppEnv>();

app.get('/', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return new Response('Unauthorized', { status: 401 });
  const [act, hunt, extra] = await Promise.all([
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
      `SELECT COUNT(*) AS qsos, COALESCE(SUM(points), 0) AS points,
              COUNT(DISTINCT site_ref) AS sites,
              COALESCE(SUM(CASE WHEN p2p = 1 THEN 1 ELSE 0 END), 0) AS p2p
       FROM hunter_qsos WHERE user_id = ?`,
    )
      .bind(user.id)
      .first<{ qsos: number; points: number; sites: number; p2p: number }>(),
    c.env.DB.prepare(
      `SELECT
        (SELECT COALESCE(MAX(c), 0) FROM (SELECT COUNT(DISTINCT site_ref) AS c FROM activations WHERE user_id = ? GROUP BY activated_at)) AS rover_max,
        (SELECT COALESCE(MAX(c), 0) FROM (SELECT COUNT(*) AS c FROM activations WHERE user_id = ? GROUP BY site_ref)) AS act_repeat_max,
        (SELECT COALESCE(MAX(c), 0) FROM (SELECT COUNT(*) AS c FROM hunter_qsos WHERE user_id = ? GROUP BY site_ref)) AS hunt_repeat_max`,
    )
      .bind(user.id, user.id, user.id)
      .first<{ rover_max: number; act_repeat_max: number; hunt_repeat_max: number }>(),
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
    hunterSites: hunt?.sites ?? 0,
    p2pCount: hunt?.p2p ?? 0,
  };
  const { current, next } = tierFor({
    points: stats.points,
    sites: stats.sites,
    summits: stats.summits,
    waters: stats.waters,
  });

  const currentByGroup: Record<AchievementGroup, number> = {
    act: stats.sites,
    hunt: stats.hunterSites,
    p2p: stats.p2pCount,
    rover: extra?.rover_max ?? 0,
    repeat: Math.max(extra?.act_repeat_max ?? 0, extra?.hunt_repeat_max ?? 0),
  };
  const achievements = ACHIEVEMENT_DEFS.map((d) => {
    const current = currentByGroup[d.group];
    return { key: d.key, group: d.group, target: d.target, current, earned: current >= d.target };
  });

  return c.json({
    user,
    stats,
    tier: {
      current: current >= 0 ? TIERS[current].key : 'none',
      next: next !== null ? TIERS[next].key : null,
    },
    achievements,
  });
});

export default app;
