import { Hono } from 'hono';
import { z } from 'zod';
import { computeActivationPoints, type SiteType } from '../../shared/scoring';
import { requireAuth } from '../auth';
import { bustStats, jsonError, parseId, sanitizeFilename } from '../lib';
import type { AppEnv } from '../types';

interface ActivationRow {
  id: number;
  user_id: number;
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
  log_file_key: string | null;
  log_file_name: string | null;
  log_file_size: number | null;
  notes: string | null;
  created_at: number;
}

const app = new Hono<AppEnv>();

const zeroIfEmpty = (v: unknown) => (v === '' || v === null || v === undefined ? 0 : v);

const activationSchema = z.object({
  site_ref: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^FOTA-[A-Z]{2,3}-\d{4}$/.test(v), '参考编号格式应为 FOTA-CN-0001'),
  qso_count: z.coerce.number().int().min(10, '至少需要 10 次有效通联').max(5000),
  color_qsos: z.preprocess(zeroIfEmpty, z.coerce.number().int().min(0).max(5000)),
  band: z.string().trim().max(12).optional().default(''),
  mode: z.string().trim().max(12).optional().default(''),
  powered: z.enum(['portable', 'mains']).optional().default('portable'),
  attire: z.enum(['casual', 'non_everyday']).optional().default('casual'),
  antenna: z.enum(['commercial', 'homebrew']).optional().default('commercial'),
  activated_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD'),
  notes: z.string().trim().max(500).optional().default(''),
});

app.get('/mine', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const rows = await c.env.DB.prepare(
    `SELECT id, user_id, callsign, site_ref, site_type, qso_count, color_qsos, band, mode, powered, attire,
            antenna, base_points, bonus_points, total_points, activated_at, log_file_name, log_file_size, notes, created_at
     FROM activations WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
  )
    .bind(user.id)
    .all<Omit<ActivationRow, 'log_file_key'>>();
  return c.json({ activations: rows.results });
});

app.post('/', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const raw = (await c.req.parseBody()) as Record<string, unknown>;
  const parsed = activationSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(c, 400, 'VALIDATION', parsed.error.issues[0]?.message ?? '参数错误');
  }
  const data = parsed.data;
  if (data.color_qsos > data.qso_count) {
    return jsonError(c, 400, 'VALIDATION', '交换主色的通联数不能超过总通联数');
  }

  const site = await c.env.DB.prepare('SELECT ref, type, name FROM sites WHERE ref = ?')
    .bind(data.site_ref)
    .first<{ ref: string; type: SiteType; name: string }>();
  if (!site) return jsonError(c, 400, 'SITE_NOT_FOUND', '这个参考编号还没登记，请先到场地页登记');

  const breakdown = computeActivationPoints({
    siteType: site.type,
    qsoCount: data.qso_count,
    colorQsos: data.color_qsos,
    attire: data.attire,
    powered: data.powered,
    antenna: data.antenna,
  });

  // Optional ADIF / CSV log upload -> R2
  let fileKey: string | null = null;
  let fileName: string | null = null;
  let fileSize: number | null = null;
  const maybeFile = raw.log_file as
    | { name?: string; size?: number; type?: string; arrayBuffer?: () => Promise<ArrayBuffer> }
    | null
    | undefined;
  if (maybeFile && typeof maybeFile === 'object' && typeof maybeFile.arrayBuffer === 'function') {
    const size = Number(maybeFile.size ?? 0);
    if (size > 2 * 1024 * 1024) {
      return jsonError(c, 400, 'FILE_TOO_LARGE', '日志文件不能超过 2 MB');
    }
    if (size > 0) {
      const safeName = sanitizeFilename(String(maybeFile.name ?? 'log.adi'));
      if (!/\.(adi|adif|csv|txt)$/i.test(safeName)) {
        return jsonError(c, 400, 'BAD_FILE_TYPE', '只支持 .adi / .adif / .csv / .txt 日志文件');
      }
      fileName = safeName;
      fileSize = size;
      fileKey = `logs/${user.id}/${crypto.randomUUID()}-${safeName}`;
      await c.env.LOGS.put(fileKey, await maybeFile.arrayBuffer(), {
        httpMetadata: { contentType: maybeFile.type || 'application/octet-stream' },
      });
    }
  }

  const now = Date.now();
  let id: number;
  try {
    const res = await c.env.DB.prepare(
      `INSERT INTO activations
       (user_id, callsign, site_ref, site_type, qso_count, color_qsos, band, mode, powered, attire, antenna,
        base_points, bonus_points, total_points, activated_at, log_file_key, log_file_name, log_file_size, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        user.id,
        user.callsign,
        site.ref,
        site.type,
        data.qso_count,
        data.color_qsos,
        data.band || null,
        data.mode || null,
        data.powered,
        data.attire,
        data.antenna,
        breakdown.base,
        breakdown.bonus,
        breakdown.total,
        data.activated_at,
        fileKey,
        fileName,
        fileSize,
        data.notes || null,
        now,
      )
      .run();
    id = Number(res.meta.last_row_id);
  } catch (err) {
    if (fileKey) {
      try {
        await c.env.LOGS.delete(fileKey);
      } catch {
        // ignore cleanup failure
      }
    }
    throw err;
  }

  await bustStats(c);
  const row = await c.env.DB.prepare(
    `SELECT id, user_id, callsign, site_ref, site_type, qso_count, color_qsos, band, mode, powered, attire,
            antenna, base_points, bonus_points, total_points, activated_at, log_file_name, log_file_size, notes, created_at
     FROM activations WHERE id = ?`,
  )
    .bind(id)
    .first();
  return c.json({ activation: row, site_name: site.name }, 201);
});

app.get('/:id/log', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的 ID');
  const row = await c.env.DB.prepare(
    'SELECT user_id, log_file_key, log_file_name FROM activations WHERE id = ?',
  )
    .bind(id)
    .first<{ user_id: number; log_file_key: string | null; log_file_name: string | null }>();
  if (!row) return jsonError(c, 404, 'NOT_FOUND', '记录不存在');
  if (row.user_id !== user.id && user.role !== 'admin') {
    return jsonError(c, 403, 'FORBIDDEN', '无权查看该日志文件');
  }
  if (!row.log_file_key) return jsonError(c, 404, 'FILE_NOT_FOUND', '这条记录没有上传日志文件');
  const object = await c.env.LOGS.get(row.log_file_key);
  if (!object) return jsonError(c, 404, 'FILE_NOT_FOUND', '日志文件已不存在');
  const filename = sanitizeFilename(row.log_file_name || 'fota-log.adi');
  return new Response(object.body as unknown as ReadableStream, {
    headers: {
      'Content-Type': object.httpMetadata?.contentType || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
});

app.delete('/:id', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的 ID');
  const row = await c.env.DB.prepare('SELECT user_id, log_file_key FROM activations WHERE id = ?')
    .bind(id)
    .first<{ user_id: number; log_file_key: string | null }>();
  if (!row) return jsonError(c, 404, 'NOT_FOUND', '记录不存在');
  if (row.user_id !== user.id && user.role !== 'admin') {
    return jsonError(c, 403, 'FORBIDDEN', '只能删除自己的激活记录');
  }
  if (row.log_file_key) {
    try {
      await c.env.LOGS.delete(row.log_file_key);
    } catch {
      // ignore cleanup failure
    }
  }
  await c.env.DB.prepare('DELETE FROM activations WHERE id = ?').bind(id).run();
  await bustStats(c);
  return c.json({ ok: true });
});

export default app;
