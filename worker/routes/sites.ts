import { Hono } from 'hono';
import { z } from 'zod';
import { requireAuth } from '../auth';
import { bustStats, jsonError } from '../lib';
import type { AppEnv } from '../types';

interface SiteRow {
  id: number;
  ref: string;
  type: string;
  name: string;
  country: string;
  lat: number | null;
  lng: number | null;
  notes: string | null;
  created_by: number | null;
  created_at: number;
  creator_callsign?: string | null;
}

const app = new Hono<AppEnv>();

app.get('/', async (c) => {
  const q = (c.req.query('q') ?? '').trim().slice(0, 60);
  const type = (c.req.query('type') ?? '').trim().toUpperCase();
  const where: string[] = ['1 = 1'];
  const params: unknown[] = [];
  if (q) {
    where.push('(s.name LIKE ? OR s.ref LIKE ? OR s.notes LIKE ?)');
    const like = `%${q.replace(/[%_]/g, '\\$&')}%`;
    params.push(like, like, like);
  }
  if (['PARK', 'SUMMIT', 'WATER', 'STREET', 'BALCONY'].includes(type)) {
    where.push('s.type = ?');
    params.push(type);
  }
  const rows = await c.env.DB.prepare(
    `SELECT s.id, s.ref, s.type, s.name, s.country, s.lat, s.lng, s.notes, s.created_by, s.created_at,
            u.callsign AS creator_callsign
     FROM sites s LEFT JOIN users u ON u.id = s.created_by
     WHERE ${where.join(' AND ')}
     ORDER BY s.id DESC LIMIT 300`,
  )
    .bind(...params)
    .all<SiteRow>();
  return c.json({ sites: rows.results });
});

const siteSchema = z.object({
  type: z.enum(['PARK', 'SUMMIT', 'WATER', 'STREET', 'BALCONY']),
  name: z.string().trim().min(1).max(80),
  country: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z]{2,3}$/.test(v), '国家代码应为 2–3 位字母，如 CN')
    .optional()
    .default('CN'),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  notes: z.string().trim().max(500).optional().default(''),
});

app.post('/', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const body = await c.req.json().catch(() => null);
  const parsed = siteSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(c, 400, 'VALIDATION', parsed.error.issues[0]?.message ?? '参数错误');
  }
  const data = parsed.data;

  const rows = await c.env.DB.prepare('SELECT ref FROM sites WHERE country = ?')
    .bind(data.country)
    .all<{ ref: string }>();
  let max = 0;
  for (const row of rows.results) {
    const m = row.ref.match(/-(\d+)$/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  const ref = `FOTA-${data.country}-${String(max + 1).padStart(4, '0')}`;
  const now = Date.now();
  try {
    await c.env.DB.prepare(
      `INSERT INTO sites (ref, type, name, country, lat, lng, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        ref,
        data.type,
        data.name,
        data.country,
        data.lat ?? null,
        data.lng ?? null,
        data.notes || null,
        user.id,
        now,
      )
      .run();
  } catch (err) {
    console.error('site insert failed', err);
    return jsonError(c, 409, 'REF_CONFLICT', '参考编号生成冲突，请重试');
  }
  await bustStats(c);
  const site = await c.env.DB.prepare(
    `SELECT s.id, s.ref, s.type, s.name, s.country, s.lat, s.lng, s.notes, s.created_by, s.created_at,
            u.callsign AS creator_callsign
     FROM sites s LEFT JOIN users u ON u.id = s.created_by
     WHERE s.ref = ?`,
  )
    .bind(ref)
    .first<SiteRow>();
  return c.json({ site }, 201);
});

app.delete('/:ref', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  if (user.role !== 'admin') return jsonError(c, 403, 'FORBIDDEN', '需要管理员权限');
  const ref = c.req.param('ref').toUpperCase();
  await c.env.DB.prepare('DELETE FROM sites WHERE ref = ?').bind(ref).run();
  await bustStats(c);
  return c.json({ ok: true });
});

export default app;
