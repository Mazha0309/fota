import { Hono } from 'hono';
import { z } from 'zod';
import { requireAuth } from '../auth';
import { jsonError, parseId } from '../lib';
import type { AppEnv } from '../types';

interface ScheduleRow {
  id: number;
  user_id: number;
  callsign: string;
  site_ref: string;
  starts_at: number;
  duration_minutes: number;
  band: string | null;
  mode: string | null;
  comment: string | null;
  created_at: number;
  site_name?: string | null;
  site_type?: string | null;
}

const app = new Hono<AppEnv>();

const SCHEDULE_COLUMNS = `sc.id, sc.user_id, sc.callsign, sc.site_ref, sc.starts_at, sc.duration_minutes,
  sc.band, sc.mode, sc.comment, sc.created_at, s.name AS site_name, s.type AS site_type`;

app.get('/', async (c) => {
  const now = Date.now();
  const rows = await c.env.DB.prepare(
    `SELECT ${SCHEDULE_COLUMNS}
     FROM scheduled_activations sc
     LEFT JOIN sites s ON s.ref = sc.site_ref
     WHERE sc.starts_at + sc.duration_minutes * 60000 >= ?
     ORDER BY sc.starts_at ASC LIMIT 40`,
  )
    .bind(now)
    .all<ScheduleRow>();
  return c.json({ schedules: rows.results, now });
});

const scheduleSchema = z.object({
  site_ref: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^FOTA-[A-Z]{2,3}-\d{4}$/.test(v), '参考编号格式应为 FOTA-CN-0001'),
  starts_at: z.coerce.number().int().positive(),
  duration_minutes: z.coerce.number().int().min(30).max(720).optional().default(120),
  band: z.string().trim().max(12).optional().default(''),
  mode: z.string().trim().max(12).optional().default(''),
  comment: z.string().trim().max(240).optional().default(''),
});

app.post('/', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const body = await c.req.json().catch(() => null);
  const parsed = scheduleSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(c, 400, 'VALIDATION', parsed.error.issues[0]?.message ?? '参数错误');
  }
  const data = parsed.data;
  const now = Date.now();
  if (data.starts_at < now - 60 * 60 * 1000) {
    return jsonError(c, 400, 'VALIDATION', '预告时间不能是过去的时间');
  }
  if (data.starts_at > now + 60 * 24 * 60 * 60 * 1000) {
    return jsonError(c, 400, 'VALIDATION', '最多提前 60 天发布预告');
  }
  const site = await c.env.DB.prepare('SELECT ref FROM sites WHERE ref = ?').bind(data.site_ref).first();
  if (!site) return jsonError(c, 400, 'SITE_NOT_FOUND', '这个参考编号还没登记');

  const res = await c.env.DB.prepare(
    `INSERT INTO scheduled_activations (user_id, callsign, site_ref, starts_at, duration_minutes, band, mode, comment, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      user.id,
      user.callsign,
      data.site_ref,
      data.starts_at,
      data.duration_minutes,
      data.band.toUpperCase() || null,
      data.mode.toUpperCase() || null,
      data.comment || null,
      now,
    )
    .run();
  const id = Number(res.meta.last_row_id);
  const row = await c.env.DB.prepare(
    `SELECT ${SCHEDULE_COLUMNS}
     FROM scheduled_activations sc LEFT JOIN sites s ON s.ref = sc.site_ref
     WHERE sc.id = ?`,
  )
    .bind(id)
    .first<ScheduleRow>();
  return c.json({ schedule: row }, 201);
});

app.delete('/:id', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的 ID');
  const row = await c.env.DB.prepare('SELECT user_id FROM scheduled_activations WHERE id = ?')
    .bind(id)
    .first<{ user_id: number }>();
  if (!row) return jsonError(c, 404, 'NOT_FOUND', '这条预告已经不存在了');
  if (row.user_id !== user.id && user.role !== 'admin') {
    return jsonError(c, 403, 'FORBIDDEN', '只能删除自己的预告');
  }
  await c.env.DB.prepare('DELETE FROM scheduled_activations WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

export default app;
