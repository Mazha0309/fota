import { Hono } from 'hono';
import { z } from 'zod';
import { computeHunterPoints } from '../../shared/scoring';
import { requireAuth } from '../auth';
import { bustStats, jsonError, parseId } from '../lib';
import type { AppEnv } from '../types';

interface HunterRow {
  id: number;
  user_id: number;
  callsign: string;
  site_ref: string;
  activator_callsign: string;
  band: string | null;
  mode: string | null;
  qso_date: string;
  outfit_color: string | null;
  points: number;
  created_at: number;
}

const app = new Hono<AppEnv>();

const hunterSchema = z.object({
  site_ref: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^FOTA-[A-Z]{2,3}-\d{4}$/.test(v), '参考编号格式应为 FOTA-CN-0001'),
  activator_callsign: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z0-9/]{3,12}$/.test(v), '激活者呼号格式不正确'),
  band: z.string().trim().max(12).optional().default(''),
  mode: z.string().trim().max(12).optional().default(''),
  qso_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD'),
  outfit_color: z.string().trim().max(30).optional().default(''),
});

app.get('/mine', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const rows = await c.env.DB.prepare(
    `SELECT id, user_id, callsign, site_ref, activator_callsign, band, mode, qso_date, outfit_color, points, created_at
     FROM hunter_qsos WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
  )
    .bind(user.id)
    .all<HunterRow>();
  return c.json({ qsos: rows.results });
});

app.post('/', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const body = await c.req.json().catch(() => null);
  const parsed = hunterSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(c, 400, 'VALIDATION', parsed.error.issues[0]?.message ?? '参数错误');
  }
  const data = parsed.data;
  const site = await c.env.DB.prepare('SELECT ref FROM sites WHERE ref = ?').bind(data.site_ref).first();
  if (!site) return jsonError(c, 400, 'SITE_NOT_FOUND', '这个参考编号还没登记');

  const points = computeHunterPoints(data.outfit_color);
  const now = Date.now();
  const res = await c.env.DB.prepare(
    `INSERT INTO hunter_qsos (user_id, callsign, site_ref, activator_callsign, band, mode, qso_date, outfit_color, points, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      user.id,
      user.callsign,
      data.site_ref,
      data.activator_callsign,
      data.band || null,
      data.mode || null,
      data.qso_date,
      data.outfit_color || null,
      points,
      now,
    )
    .run();
  const id = Number(res.meta.last_row_id);
  await bustStats(c);
  const row = await c.env.DB.prepare(
    `SELECT id, user_id, callsign, site_ref, activator_callsign, band, mode, qso_date, outfit_color, points, created_at
     FROM hunter_qsos WHERE id = ?`,
  )
    .bind(id)
    .first<HunterRow>();
  return c.json({ qso: row }, 201);
});

app.delete('/:id', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的 ID');
  const row = await c.env.DB.prepare('SELECT user_id FROM hunter_qsos WHERE id = ?')
    .bind(id)
    .first<{ user_id: number }>();
  if (!row) return jsonError(c, 404, 'NOT_FOUND', '记录不存在');
  if (row.user_id !== user.id && user.role !== 'admin') {
    return jsonError(c, 403, 'FORBIDDEN', '只能删除自己的通联记录');
  }
  await c.env.DB.prepare('DELETE FROM hunter_qsos WHERE id = ?').bind(id).run();
  await bustStats(c);
  return c.json({ ok: true });
});

export default app;
