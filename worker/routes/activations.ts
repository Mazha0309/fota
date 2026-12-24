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

  // Rules v1.1: logs must be submitted within 14 days after the activation.
  const activatedMs = Date.parse(`${data.activated_at}T00:00:00Z`);
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  const dayMs = 24 * 60 * 60 * 1000;
  if (!Number.isFinite(activatedMs)) {
    return jsonError(c, 400, 'VALIDATION', '激活日期格式不正确');
  }
  if (activatedMs > todayUtc.getTime() + dayMs) {
    return jsonError(c, 400, 'DATE_RANGE', '激活日期不能晚于今天');
  }
  if (activatedMs < todayUtc.getTime() - 14 * dayMs) {
    return jsonError(c, 400, 'DATE_RANGE', '激活日志需在活动结束后 14 天内提交');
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

  // Optional ADIF / CSV log upload -> D1 (activation_logs table, BLOB)
  // Kept under 1 MB so the row stays well below D1's 2 MB row limit.
  const MAX_LOG_BYTES = 1024 * 1024;
  let fileContent: ArrayBuffer | null = null;
  let fileName: string | null = null;
  let fileSize: number | null = null;
  const maybeFile = raw.log_file as
    | { name?: string; size?: number; type?: string; arrayBuffer?: () => Promise<ArrayBuffer> }
    | null
    | undefined;
  if (maybeFile && typeof maybeFile === 'object' && typeof maybeFile.arrayBuffer === 'function') {
    const declaredSize = Number(maybeFile.size ?? 0);
    if (declaredSize > MAX_LOG_BYTES) {
      return jsonError(c, 400, 'FILE_TOO_LARGE', '日志文件不能超过 1 MB');
    }
    const buffer = await maybeFile.arrayBuffer();
    if (buffer.byteLength > MAX_LOG_BYTES) {
      return jsonError(c, 400, 'FILE_TOO_LARGE', '日志文件不能超过 1 MB');
    }
    if (buffer.byteLength > 0) {
      const safeName = sanitizeFilename(String(maybeFile.name ?? 'log.adi'));
      if (!/\.(adi|adif|csv|txt)$/i.test(safeName)) {
        return jsonError(c, 400, 'BAD_FILE_TYPE', '只支持 .adi / .adif / .csv / .txt 日志文件');
      }
      fileName = safeName;
      fileSize = buffer.byteLength;
      fileContent = buffer;
    }
  }
  if (!fileName || !fileContent) {
    return jsonError(c, 400, 'LOG_REQUIRED', '必须上传激活日志（.adi / .adif / .csv / .txt，≤ 1 MB）');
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
        null,
        fileName,
        fileSize,
        data.notes || null,
        now,
      )
      .run();
    id = Number(res.meta.last_row_id);
    if (fileContent) {
      try {
        await c.env.DB.prepare(
          'INSERT INTO activation_logs (activation_id, content, created_at) VALUES (?, ?, ?)',
        )
          .bind(id, fileContent, now)
          .run();
      } catch (err) {
        await c.env.DB.prepare('DELETE FROM activations WHERE id = ?').bind(id).run().catch(() => undefined);
        throw err;
      }
    }
  } catch (err) {
    console.error('activation insert failed', err);
    return jsonError(c, 500, 'INTERNAL', '保存激活记录失败，请稍后再试');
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
    `SELECT a.user_id, a.log_file_name, l.content
     FROM activations a LEFT JOIN activation_logs l ON l.activation_id = a.id
     WHERE a.id = ?`,
  )
    .bind(id)
    .first<{ user_id: number; log_file_name: string | null; content: unknown }>();
  if (!row) return jsonError(c, 404, 'NOT_FOUND', '记录不存在');
  if (row.user_id !== user.id && user.role !== 'admin') {
    return jsonError(c, 403, 'FORBIDDEN', '无权查看该日志文件');
  }
  if (!row.log_file_name) return jsonError(c, 404, 'FILE_NOT_FOUND', '这条记录没有上传日志文件');
  const bytes = toBytes(row.content);
  if (!bytes) return jsonError(c, 404, 'FILE_NOT_FOUND', '日志文件已不存在');
  const filename = sanitizeFilename(row.log_file_name || 'fota-log.adi');
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': String(bytes.byteLength),
      'Cache-Control': 'private, no-store',
    },
  });
});

app.delete('/:id', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的 ID');
  const row = await c.env.DB.prepare('SELECT user_id FROM activations WHERE id = ?')
    .bind(id)
    .first<{ user_id: number }>();
  if (!row) return jsonError(c, 404, 'NOT_FOUND', '记录不存在');
  if (row.user_id !== user.id && user.role !== 'admin') {
    return jsonError(c, 403, 'FORBIDDEN', '只能删除自己的激活记录');
  }
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM activation_logs WHERE activation_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM activations WHERE id = ?').bind(id),
  ]);
  await bustStats(c);
  return c.json({ ok: true });
});

function toBytes(value: unknown): Uint8Array | null {
  if (value === null || value === undefined) return null;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (Array.isArray(value)) return Uint8Array.from(value as number[]);
  if (typeof value === 'string') return new TextEncoder().encode(value);
  return null;
}

export default app;
