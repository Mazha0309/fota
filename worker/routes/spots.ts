import { Hono } from 'hono';
import { z } from 'zod';
import { requireAuth } from '../auth';
import { bustStats, jsonError, parseId } from '../lib';
import type { AppEnv } from '../types';

interface SpotRow {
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
}

const app = new Hono<AppEnv>();
const SPOT_TTL_MINUTES = 30;

app.get('/', async (c) => {
  const limitRaw = Number(c.req.query('limit') ?? 50);
  const limit = Math.min(Math.max(Number.isFinite(limitRaw) ? limitRaw : 50, 1), 100);
  const now = Date.now();
  const rows = await c.env.DB.prepare(
    `SELECT id, user_id, callsign, ref, freq_khz, mode, comment, outfit_color, spotted_at, expires_at
     FROM spots WHERE expires_at > ? ORDER BY spotted_at DESC LIMIT ?`,
  )
    .bind(now, limit)
    .all<SpotRow>();
  const user = c.get('user');
  const spots = rows.results.map((row) => ({
    ...row,
    remaining_minutes: Math.max(1, Math.round((row.expires_at - now) / 60000)),
    mine: !!user && user.id === row.user_id,
  }));
  return c.json({ spots, now });
});

const spotSchema = z.object({
  callsign: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z0-9/]{3,12}$/.test(v), '激活者呼号格式不正确'),
  ref: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^FOTA-[A-Z]{2,3}-\d{4}$/.test(v), '参考编号格式应为 FOTA-CN-0001'),
  freq_khz: z.coerce.number().int().min(1).max(1_300_000),
  mode: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z0-9/+-]{1,12}$/.test(v), '模式格式不正确'),
  comment: z.string().trim().max(240).optional().default(''),
  outfit_color: z.string().trim().max(30).optional().default(''),
  duration_minutes: z.coerce.number().int().min(15).max(240).optional().default(30),
});

app.post('/', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const body = await c.req.json().catch(() => null);
  const parsed = spotSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(c, 400, 'VALIDATION', parsed.error.issues[0]?.message ?? '参数错误');
  }
  const data = parsed.data;
  const site = await c.env.DB.prepare('SELECT ref FROM sites WHERE ref = ?').bind(data.ref).first();
  if (!site) return jsonError(c, 400, 'SITE_NOT_FOUND', '这个参考编号还没登记，请先到场地页登记');

  const now = Date.now();
  const expiresAt = now + data.duration_minutes * 60_000;
  const res = await c.env.DB.prepare(
    `INSERT INTO spots (user_id, callsign, ref, freq_khz, mode, comment, outfit_color, spotted_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      user.id,
      data.callsign,
      data.ref,
      data.freq_khz,
      data.mode,
      data.comment || null,
      data.outfit_color || null,
      now,
      expiresAt,
    )
    .run();
  const id = Number(res.meta.last_row_id);
  await bustStats(c);
  const row = await c.env.DB.prepare(
    'SELECT id, user_id, callsign, ref, freq_khz, mode, comment, outfit_color, spotted_at, expires_at FROM spots WHERE id = ?',
  )
    .bind(id)
    .first<SpotRow>();
  return c.json(
    {
      spot: row
        ? { ...row, remaining_minutes: data.duration_minutes, mine: true }
        : null,
    },
    201,
  );
});

app.post('/:id/respot', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的 ID');
  const now = Date.now();
  const row = await c.env.DB.prepare(
    'SELECT id, user_id, callsign, ref, freq_khz, mode, comment, outfit_color, spotted_at, expires_at FROM spots WHERE id = ?',
  )
    .bind(id)
    .first<SpotRow>();
  if (!row) return jsonError(c, 404, 'NOT_FOUND', '这条 Spot 已经不存在了');
  const expiresAt = now + SPOT_TTL_MINUTES * 60_000;
  await c.env.DB.prepare('UPDATE spots SET spotted_at = ?, expires_at = ? WHERE id = ?')
    .bind(now, expiresAt, id)
    .run();
  await bustStats(c);
  return c.json({
    spot: {
      ...row,
      spotted_at: now,
      expires_at: expiresAt,
      remaining_minutes: SPOT_TTL_MINUTES,
      mine: row.user_id === user.id,
    },
  });
});

app.delete('/:id', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的 ID');
  const row = await c.env.DB.prepare('SELECT id, user_id FROM spots WHERE id = ?')
    .bind(id)
    .first<{ id: number; user_id: number }>();
  if (!row) return jsonError(c, 404, 'NOT_FOUND', '这条 Spot 已经不存在了');
  if (row.user_id !== user.id && user.role !== 'admin') {
    return jsonError(c, 403, 'FORBIDDEN', '只能删除自己的 Spot');
  }
  await c.env.DB.prepare('DELETE FROM spots WHERE id = ?').bind(id).run();
  await bustStats(c);
  return c.json({ ok: true });
});

export default app;
