import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { computeActivationPoints, type SiteType } from '../../shared/scoring';
import { parseLogText } from '../../shared/logparser';
import { requireAuth } from '../auth';
import { bustStats, jsonError, parseId, sanitizeFilename } from '../lib';
import type { AppEnv } from '../types';

const app = new Hono<AppEnv>();

const zeroIfEmpty = (v: unknown) => (v === '' || v === null || v === undefined ? 0 : v);

const activationSchema = z.object({
  site_ref: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^FOTA-[A-Z]{2,3}-\d{4}$/.test(v), '参考编号格式应为 FOTA-CN-0001'),
  color_qsos: z.preprocess(zeroIfEmpty, z.coerce.number().int().min(0).max(5000)),
  band: z.string().trim().max(12).optional().default(''),
  mode: z.string().trim().max(12).optional().default(''),
  powered: z.enum(['portable', 'mains']).optional().default('portable'),
  attire: z.enum(['casual', 'non_everyday']).optional().default('casual'),
  antenna: z.enum(['commercial', 'homebrew']).optional().default('commercial'),
  activated_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD'),
  notes: z.string().trim().max(500).optional().default(''),
});

const MAX_LOG_BYTES = 1024 * 1024;
const MAX_LOG_QSOS = 5000;

app.get('/mine', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const rows = await c.env.DB.prepare(
    `SELECT id, user_id, callsign, site_ref, site_type, qso_count, color_qsos, band, mode, powered, attire,
            antenna, base_points, bonus_points, total_points, activated_at, log_file_name, log_file_size, notes, created_at
     FROM activations WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
  )
    .bind(user.id)
    .all();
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

  const site = await c.env.DB.prepare('SELECT ref, type, name FROM sites WHERE ref = ?')
    .bind(data.site_ref)
    .first<{ ref: string; type: SiteType; name: string }>();
  if (!site) return jsonError(c, 400, 'SITE_NOT_FOUND', '这个参考编号还没登记，请先到场地页登记');

  // Log file is mandatory (ADIF / CSV). QSO count is derived from the log itself.
  const maybeFile = raw.log_file as
    | { name?: string; size?: number; arrayBuffer?: () => Promise<ArrayBuffer> }
    | null
    | undefined;
  if (!maybeFile || typeof maybeFile !== 'object' || typeof maybeFile.arrayBuffer !== 'function') {
    return jsonError(c, 400, 'LOG_REQUIRED', '必须上传激活日志（ADIF / CSV，≤ 1 MB）');
  }
  const declaredSize = Number(maybeFile.size ?? 0);
  if (declaredSize > MAX_LOG_BYTES) {
    return jsonError(c, 400, 'FILE_TOO_LARGE', '日志文件不能超过 1 MB');
  }
  const buffer = await maybeFile.arrayBuffer();
  if (buffer.byteLength > MAX_LOG_BYTES) {
    return jsonError(c, 400, 'FILE_TOO_LARGE', '日志文件不能超过 1 MB');
  }
  if (buffer.byteLength === 0) {
    return jsonError(c, 400, 'LOG_REQUIRED', '日志文件是空的');
  }
  const safeName = sanitizeFilename(String(maybeFile.name ?? 'log.adi'));
  if (!/\.(adi|adif|csv|txt)$/i.test(safeName)) {
    return jsonError(c, 400, 'BAD_FILE_TYPE', '只支持 .adi / .adif / .csv / .txt 日志文件');
  }

  const logText = new TextDecoder('utf-8').decode(buffer);
  const log = parseLogText(safeName, logText);
  if (log.issues.length > 0) {
    const first = log.issues[0];
    return jsonError(
      c,
      400,
      'LOG_PARSE',
      first.row > 0
        ? `日志解析失败（第 ${first.row} 行）：${first.message}`
        : `日志解析失败：${first.message}`,
    );
  }
  if (log.qsoCount > MAX_LOG_QSOS) {
    return jsonError(c, 400, 'LOG_TOO_MANY', `单次激活日志最多 ${MAX_LOG_QSOS} 条 QSO`);
  }
  if (log.qsoCount < 10) {
    return jsonError(c, 400, 'TOO_FEW_QSOS', `至少需要 10 条有效 QSO（当前日志解析到 ${log.qsoCount} 条）`);
  }
  if (log.dates.length > 1) {
    return jsonError(
      c,
      400,
      'LOG_DATE_MIXED',
      `日志包含多个 UTC 日期（${log.dates.join('、')}）；一次激活只记单个 UTC 日，请拆分后提交`,
    );
  }
  const logDate = log.dates[0];
  if (logDate !== data.activated_at) {
    return jsonError(
      c,
      400,
      'DATE_MISMATCH',
      `日志中的 QSO 日期（${logDate}）与激活日期（${data.activated_at}）不一致`,
    );
  }
  const nowDate = new Date();
  const todayUtc = `${nowDate.getUTCFullYear()}-${String(nowDate.getUTCMonth() + 1).padStart(2, '0')}-${String(
    nowDate.getUTCDate(),
  ).padStart(2, '0')}`;
  if (logDate > todayUtc) {
    return jsonError(c, 400, 'DATE_RANGE', '日志中的 QSO 日期不能晚于今天（UTC）');
  }
  const todayStartMs = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate());
  const logStartMs = Date.parse(`${logDate}T00:00:00Z`);
  if (logStartMs < todayStartMs - 14 * 24 * 60 * 60 * 1000) {
    return jsonError(c, 400, 'DATE_RANGE', 'FOTA 规则要求激活结束后 14 天内提交日志');
  }
  if (log.records.some((r) => r.call === user.callsign.toUpperCase())) {
    return jsonError(c, 400, 'LOG_SELF', '日志中包含与本人呼号相同的 QSO，不能自己通联自己');
  }

  const qsoCount = log.qsoCount;
  if (data.color_qsos > qsoCount) {
    return jsonError(c, 400, 'VALIDATION', '交换主色的通联数不能超过日志中的有效 QSO 数');
  }

  // Same site, same operator, same UTC day = one activation (merge outings into one log).
  const existing = await c.env.DB.prepare(
    'SELECT id FROM activations WHERE user_id = ? AND site_ref = ? AND activated_at = ? LIMIT 1',
  )
    .bind(user.id, site.ref, data.activated_at)
    .first<{ id: number }>();
  if (existing) {
    return jsonError(
      c,
      409,
      'DUPLICATE_ACTIVATION',
      '同一场地同一 UTC 日已经提交过激活；请把多次通联合并成一份日志，删除旧记录后再提交',
    );
  }

  const breakdown = computeActivationPoints({
    siteType: site.type,
    qsoCount,
    colorQsos: data.color_qsos,
    attire: data.attire,
    powered: data.powered,
    antenna: data.antenna,
  });

  const now = Date.now();
  const fileKey = `logs/activations/${user.id}/${crypto.randomUUID()}-${safeName}`;
  await c.env.LOGS.put(fileKey, buffer, { httpMetadata: { contentType: 'application/octet-stream' } });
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
        qsoCount,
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
        safeName,
        buffer.byteLength,
        data.notes || null,
        now,
      )
      .run();
    id = Number(res.meta.last_row_id);
  } catch (err) {
    console.error('activation insert failed', err);
    await c.env.LOGS.delete(fileKey).catch(() => undefined);
    return jsonError(c, 500, 'INTERNAL', '保存激活记录失败，请稍后再试');
  }

  // POTA-style: activator logs credit registered hunters automatically (+1 per unique QSO).
  let autoCredited = 0;
  try {
    autoCredited = await creditHuntersFromLog(c, {
      activationId: id,
      activatorId: user.id,
      activatorCallsign: user.callsign,
      siteRef: site.ref,
      createdAt: now,
      records: log.records,
    });
  } catch (err) {
    console.error('auto hunter credit failed', err);
  }

  await bustStats(c);
  const row = await c.env.DB.prepare(
    `SELECT id, user_id, callsign, site_ref, site_type, qso_count, color_qsos, band, mode, powered, attire,
            antenna, base_points, bonus_points, total_points, activated_at, log_file_name, log_file_size, notes, created_at
     FROM activations WHERE id = ?`,
  )
    .bind(id)
    .first();
  return c.json({ activation: row, site_name: site.name, auto_credited: autoCredited, duplicates: log.duplicates }, 201);
});

async function creditHuntersFromLog(
  c: Context<AppEnv>,
  ctx: {
    activationId: number;
    activatorId: number;
    activatorCallsign: string;
    siteRef: string;
    createdAt: number;
    records: Array<{ call: string; qso_date: string; band: string; mode: string }>;
  },
): Promise<number> {
  const users = await c.env.DB.prepare('SELECT id, callsign FROM users').all<{ id: number; callsign: string }>();
  const byCall = new Map<string, { id: number; callsign: string }>();
  for (const u of users.results) {
    if (u.id !== ctx.activatorId) byCall.set(u.callsign.toUpperCase(), u);
  }
  // Collapse duplicate log records into unique (hunter, band, mode, date) keys.
  const combos = new Map<string, { hunterId: number; hunterCall: string; band: string; mode: string; date: string }>();
  for (const rec of ctx.records) {
    const hunter = byCall.get(rec.call.toUpperCase());
    if (!hunter) continue;
    const key = `${hunter.id}|${rec.band}|${rec.mode}|${rec.qso_date}`;
    if (combos.has(key)) continue;
    combos.set(key, { hunterId: hunter.id, hunterCall: hunter.callsign, band: rec.band, mode: rec.mode, date: rec.qso_date });
  }
  if (combos.size === 0) return 0;

  const stmt = `INSERT INTO hunter_qsos
      (user_id, callsign, site_ref, activator_callsign, band, mode, qso_date, outfit_color, points, p2p, p2p_ref, source, source_activation_id, created_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, NULL, 1, 0, NULL, 'activator_log', ?, ?
    WHERE NOT EXISTS (
      SELECT 1 FROM hunter_qsos
      WHERE user_id = ? AND activator_callsign = ? AND site_ref = ?
        AND COALESCE(band, '') = ? AND COALESCE(mode, '') = ? AND qso_date = ?
    )`;
  const items = Array.from(combos.values());
  let credited = 0;
  for (let i = 0; i < items.length; i += 50) {
    const chunk = items.slice(i, i + 50);
    const statements = chunk.map((it) =>
      c.env.DB.prepare(stmt).bind(
        it.hunterId,
        it.hunterCall,
        ctx.siteRef,
        ctx.activatorCallsign,
        it.band,
        it.mode,
        it.date,
        ctx.activationId,
        ctx.createdAt,
        it.hunterId,
        ctx.activatorCallsign,
        ctx.siteRef,
        it.band,
        it.mode,
        it.date,
      ),
    );
    const results = await c.env.DB.batch(statements);
    for (const r of results) credited += Number(r.meta.changes ?? 0);
  }
  return credited;
}

app.get('/:id/log', requireAuth, async (c) => {
  const user = c.get('user');
  if (!user) return jsonError(c, 401, 'UNAUTHORIZED', '请先登录');
  const id = parseId(c.req.param('id'));
  if (!id) return jsonError(c, 400, 'VALIDATION', '无效的 ID');
  const row = await c.env.DB.prepare(
    `SELECT a.user_id, a.log_file_name, a.log_file_key, l.content
     FROM activations a LEFT JOIN activation_logs l ON l.activation_id = a.id
     WHERE a.id = ?`,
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
  // Legacy fallback: logs stored in D1 before R2 was enabled.
  const bytes = toBytes(row.content);
  if (!bytes) return jsonError(c, 404, 'FILE_NOT_FOUND', '日志文件已不存在');
  return new Response(bytes as unknown as BodyInit, { headers: { ...headers, 'Content-Length': String(bytes.byteLength) } });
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
  if (row.log_file_key) await c.env.LOGS.delete(row.log_file_key).catch(() => undefined);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM activation_logs WHERE activation_id = ?').bind(id),
    c.env.DB.prepare("DELETE FROM hunter_qsos WHERE source = 'activator_log' AND source_activation_id = ?").bind(id),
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
