import { Hono } from 'hono';
import { z } from 'zod';
import { computeHunterPoints } from '../../shared/scoring';
import { requireAuth } from '../auth';
import { bustStats, jsonError, parseId, sanitizeFilename } from '../lib';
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
  log_file_name: string | null;
  log_file_size: number | null;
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

const QSO_COLUMNS = `id, user_id, callsign, site_ref, activator_callsign, band, mode, qso_date, outfit_color,
  points, log_file_name, log_file_size, created_at`;

app.get('/mine', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const rows = await c.env.DB.prepare(
    `SELECT ${QSO_COLUMNS} FROM hunter_qsos WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
  )
    .bind(user.id)
    .all<HunterRow>();
  return c.json({ qsos: rows.results });
});

app.post('/', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const raw = (await c.req.parseBody()) as Record<string, unknown>;
  const parsed = hunterSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(c, 400, 'VALIDATION', parsed.error.issues[0]?.message ?? '参数错误');
  }
  const data = parsed.data;
  const site = await c.env.DB.prepare('SELECT ref FROM sites WHERE ref = ?').bind(data.site_ref).first();
  if (!site) return jsonError(c, 400, 'SITE_NOT_FOUND', '这个参考编号还没登记');

  // Optional ADIF / CSV / TXT log upload -> D1 (hunter_logs table, BLOB, <= 1 MB).
  const MAX_LOG_BYTES = 1024 * 1024;
  let fileContent: ArrayBuffer | null = null;
  let fileName: string | null = null;
  let fileSize: number | null = null;
  const maybeFile = raw.log_file as
    | { name?: string; size?: number; arrayBuffer?: () => Promise<ArrayBuffer> }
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

  const points = computeHunterPoints(data.outfit_color);
  const now = Date.now();
  let id: number;
  try {
    const res = await c.env.DB.prepare(
      `INSERT INTO hunter_qsos
       (user_id, callsign, site_ref, activator_callsign, band, mode, qso_date, outfit_color, points,
        log_file_name, log_file_size, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        fileName,
        fileSize,
        now,
      )
      .run();
    id = Number(res.meta.last_row_id);
    if (fileContent) {
      try {
        await c.env.DB.prepare(
          'INSERT INTO hunter_logs (hunter_qso_id, content, created_at) VALUES (?, ?, ?)',
        )
          .bind(id, fileContent, now)
          .run();
      } catch (err) {
        await c.env.DB.prepare('DELETE FROM hunter_qsos WHERE id = ?').bind(id).run().catch(() => undefined);
        throw err;
      }
    }
  } catch (err) {
    console.error('hunter qso insert failed', err);
    return jsonError(c, 500, 'INTERNAL', '保存通联记录失败，请稍后再试');
  }

  await bustStats(c);
  const row = await c.env.DB.prepare(`SELECT ${QSO_COLUMNS} FROM hunter_qsos WHERE id = ?`)
    .bind(id)
    .first<HunterRow>();
  return c.json({ qso: row }, 201);
});

app.get('/:id/log', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的 ID');
  const row = await c.env.DB.prepare(
    `SELECT h.user_id, h.log_file_name, l.content
     FROM hunter_qsos h LEFT JOIN hunter_logs l ON l.hunter_qso_id = h.id
     WHERE h.id = ?`,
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
  const row = await c.env.DB.prepare('SELECT user_id FROM hunter_qsos WHERE id = ?')
    .bind(id)
    .first<{ user_id: number }>();
  if (!row) return jsonError(c, 404, 'NOT_FOUND', '记录不存在');
  if (row.user_id !== user.id && user.role !== 'admin') {
    return jsonError(c, 403, 'FORBIDDEN', '只能删除自己的通联记录');
  }
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM hunter_logs WHERE hunter_qso_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM hunter_qsos WHERE id = ?').bind(id),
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
