import { Hono } from 'hono';
import type { AppEnv } from '../types';

interface StatsPayload {
  operators: number;
  sites: number;
  active_spots: number;
  activations: number;
  qsos: number;
}

const app = new Hono<AppEnv>();

app.get('/', async (c) => {
  try {
    const cached = await c.env.KV.get<StatsPayload>('cache:stats', 'json');
    if (cached) return c.json(cached);
  } catch {
    // ignore cache failure
  }
  const now = Date.now();
  const [ops, sites, spots, acts, actQsos, huntQsos] = await Promise.all([
    c.env.DB.prepare('SELECT COUNT(*) AS c FROM users').first<{ c: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS c FROM sites').first<{ c: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS c FROM spots WHERE expires_at > ?').bind(now).first<{ c: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS c FROM activations').first<{ c: number }>(),
    c.env.DB.prepare('SELECT COALESCE(SUM(qso_count), 0) AS c FROM activations').first<{ c: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS c FROM hunter_qsos').first<{ c: number }>(),
  ]);
  const payload: StatsPayload = {
    operators: ops?.c ?? 0,
    sites: sites?.c ?? 0,
    active_spots: spots?.c ?? 0,
    activations: acts?.c ?? 0,
    qsos: (actQsos?.c ?? 0) + (huntQsos?.c ?? 0),
  };
  try {
    await c.env.KV.put('cache:stats', JSON.stringify(payload), { expirationTtl: 45 });
  } catch {
    // ignore
  }
  return c.json(payload);
});

export default app;
