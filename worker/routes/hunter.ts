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
  p2p: number;
  p2p_ref: string | null;
  source: string;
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
  p2p: z.string().trim().optional().default('0'),
  p2p_ref: z.string().trim().optional().default(''),
});

const QSO_COLUMNS = `id, user_id, callsign, site_ref, activator_callsign, band, mode, qso_date, outfit_color,
  points, p2p, p2p_ref, source, log_file_name, log_file_size, created_at`;

app.get('/mine', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const rows = await c.env.DB.prepare(
    `SELECT ${QSO_COLUMNS} FROM hunter_qsos WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 150`,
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
  const band = data.band.toUpperCase();
  const mode = data.mode.toUpperCase();

  const site = await c.env.DB.prepare('SELECT ref FROM sites WHERE ref = ?').bind(data.site_ref).first();
  if (!site) return jsonError(c, 400, 'SITE_NOT_FOUND', '这个参考编号还没登记');

  const isP2p = data.p2p === '1' || data.p2p === 'true';
  let p2pRef: string | null = null;
  if (isP2p) {
    const ref = data.p2p_ref.toUpperCase();
    if (!/^FOTA-[A-Z]{2,3}-\d{4}$/.test(ref)) {
      return jsonError(c, 400, 'VALIDATION', 'P2P 通联需要填写你自己正在激活的场地编号');
    }
    if (ref === data.site_ref) {
      return jsonError(c, 400, 'VALIDATION', 'P2P 场地不能和对方场地相同');
    }
    const own = await c.env.DB.prepare('SELECT ref FROM sites WHERE ref = ?').bind(ref).first();
    if (!own) return jsonError(c, 400, 'SITE_NOT_FOUND', '你的 P2P 场地编号还没登记');
    p2pRef = ref;
  }

  // Optional ADIF / CSV / TXT log upload -> R2 (<= 1 MB).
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

  // Duplicate check / upgrade of an auto-credited row from an activator's log.
  const existing = await c.env.DB.prepare(
    `SELECT id, source, log_file_key, log_file_name, log_file_size FROM hunter_qsos
     WHERE user_id = ? AND activator_callsign = ? AND site_ref = ?
       AND UPPER(COALESCE(band, '')) = ? AND UPPER(COALESCE(mode, '')) = ? AND qso_date = ?
     LIMIT 1`,
  )
    .bind(user.id, data.activator_callsign, data.site_ref, band, mode, data.qso_date)
    .first<{ id: number; source: string; log_file_key: string | null; log_file_name: string | null; log_file_size: number | null }>();
  if (existing && existing.source !== 'activator_log') {
    return jsonError(c, 409, 'DUPLICATE_QSO', '这条通联已经记录过了（同一激活者、场地、波段、模式、UTC 日期只计一次）');
  }

  const points = computeHunterPoints(data.outfit_color, isP2p);
  const now = Date.now();
  let fileKey: string | null = null;
  if (fileContent && fileName) {
    fileKey = `logs/hunters/${user.id}/${crypto.randomUUID()}-${fileName}`;
    await c.env.LOGS.put(fileKey, fileContent, { httpMetadata: { contentType: 'application/octet-stream' } });
  }

  let id: number;
  try {
    if (existing) {
      // Upgrade the auto-credited row with the hunter's own details (color, P2P, uploaded log).
      await c.env.DB.prepare(
        `UPDATE hunter_qsos
         SET outfit_color = ?, points = ?, p2p = ?, p2p_ref = ?, source = 'self', source_activation_id = NULL,
             log_file_name = ?, log_file_size = ?, log_file_key = ?, created_at = ?
         WHERE id = ?`,
      )
        .bind(
          data.outfit_color || null,
          points,
          isP2p ? 1 : 0,
          p2pRef,
          fileName ?? existing.log_file_name,
          fileSize ?? existing.log_file_size,
          fileKey ?? existing.log_file_key,
          now,
          existing.id,
        )
        .run();
      id = existing.id;
    } else {
      const res = await c.env.DB.prepare(
        `INSERT INTO hunter_qsos
         (user_id, callsign, site_ref, activator_callsign, band, mode, qso_date, outfit_color, points,
          p2p, p2p_ref, source, source_activation_id, log_file_name, log_file_size, log_file_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'self', NULL, ?, ?, ?, ?)`,
      )
        .bind(
          user.id,
          user.callsign,
          data.site_ref,
          data.activator_callsign,
          band || null,
          mode || null,
          data.qso_date,
          data.outfit_color || null,
          points,
          isP2p ? 1 : 0,
          p2pRef,
          fileName,
          fileSize,
          fileKey,
          now,
        )
        .run();
      id = Number(res.meta.last_row_id);
    }
  } catch (err) {
    console.error('hunter qso save failed', err);
    if (fileKey) await c.env.LOGS.delete(fileKey).catch(() => undefined);
    return jsonError(c, 500, 'INTERNAL', '保存通联记录失败，请稍后再试');
  }

  await bustStats(c);
  const row = await c.env.DB.prepare(`SELECT ${QSO_COLUMNS} FROM hunter_qsos WHERE id = ?`)
    .bind(id)
    .first<HunterRow>();
  return c.json({ qso: row, upgraded: Boolean(existing) }, existing ? 200 : 201);
});

app.get('/:id/log', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的 ID');
  const row = await c.env.DB.prepare(
    `SELECT h.user_id, h.log_file_name, h.log_file_key, l.content
     FROM hunter_qsos h LEFT JOIN hunter_logs l ON l.hunter_qso_id = h.id
     WHERE h.id = ?`,
  )
    .bind(id)
    .first<{ user_id: number; log_file_name: string | null; log_file_key: string | null; content: unknown }>();
  if (!row) return jsonError(c, 404, 'NOT_FOUND', '记录不存在');
  if (row.user_id !== user.id && user.role !== 'admin') {
    return jsonError(c, 403, 'FORBIDDEN', '无权查看该日志文件');
  }
  if (!row.log_file_name) return jsonError(c, 404, 'FILE_NOT_FOUND', '这条记录没有上传日志文件');
  const filename = sanitizeFilename(row.log_file_name || 'fota-log.adi');
  const headers = {
    'Content-Type': 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'private, no-store',
  };
  if (row.log_file_key) {
    const object = await c.env.LOGS.get(row.log_file_key);
    if (object) return new Response(object.body as unknown as BodyInit, { headers });
  }
  const bytes = toBytes(row.content);
  if (!bytes) return jsonError(c, 404, 'FILE_NOT_FOUND', '日志文件已不存在');
  return new Response(bytes as unknown as BodyInit, { headers: { ...headers, 'Content-Length': String(bytes.byteLength) } });
});

app.delete('/:id', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的 ID');
  const row = await c.env.DB.prepare('SELECT user_id, log_file_key FROM hunter_qsos WHERE id = ?')
    .bind(id)
    .first<{ user_id: number; log_file_key: string | null }>();
  if (!row) return jsonError(c, 404, 'NOT_FOUND', '记录不存在');
  if (row.user_id !== user.id && user.role !== 'admin') {
    return jsonError(c, 403, 'FORBIDDEN', '只能删除自己的通联记录');
  }
  if (row.log_file_key) await c.env.LOGS.delete(row.log_file_key).catch(() => undefined);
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
