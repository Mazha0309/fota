// Shared ADIF / CSV log parser used by both the Worker (authoritative validation)
// and the frontend (live QSO count preview before upload).

export interface ParsedQso {
  call: string;
  qso_date: string; // YYYY-MM-DD (UTC)
  time_on: string; // HHMM or HHMMSS (UTC)
  band: string;
  mode: string;
  park_ref: string;
}

export interface LogParseIssue {
  row: number;
  message: string;
}

export interface LogParseResult {
  format: 'adif' | 'csv' | 'unknown';
  records: ParsedQso[];
  qsoCount: number;
  duplicates: number;
  issues: LogParseIssue[];
  dates: string[];
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function normalizeQsoDate(raw: string): string | null {
  const s = raw.trim();
  let y = '';
  let m = '';
  let d = '';
  let match = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (match) {
    y = match[1];
    m = match[2];
    d = match[3];
  } else {
    match = s.match(/^(\d{4})(\d{2})(\d{2})/);
    if (match) {
      y = match[1];
      m = match[2];
      d = match[3];
    } else {
      match = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
      if (match) {
        m = match[1];
        d = match[2];
        y = match[3];
      }
    }
  }
  if (!y || !m || !d) return null;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function normalizeTimeOn(raw: string): string | null {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.length < 4 || digits.length > 6) return null;
  const hh = Number(digits.slice(0, 2));
  const mm = Number(digits.slice(2, 4));
  const ss = digits.length >= 6 ? Number(digits.slice(4, 6)) : 0;
  if (hh > 23 || mm > 59 || ss > 59) return null;
  return digits.length >= 6 ? digits.slice(0, 6) : digits.slice(0, 4);
}

export function freqToBand(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[^0-9.]/g, '');
  if (!cleaned) return '';
  let mhz = Number(cleaned);
  if (!Number.isFinite(mhz) || mhz <= 0) return '';
  if (mhz > 10000) mhz = mhz / 1000; // Hz input
  else if (mhz > 1000) mhz = mhz / 1000; // kHz input
  const ranges: Array<[number, number, string]> = [
    [1.8, 2.0, '160m'],
    [3.5, 4.0, '80m'],
    [5.3, 5.4, '60m'],
    [7.0, 7.3, '40m'],
    [10.1, 10.15, '30m'],
    [14.0, 14.35, '20m'],
    [18.068, 18.168, '17m'],
    [21.0, 21.45, '15m'],
    [24.89, 24.99, '12m'],
    [28.0, 29.7, '10m'],
    [50.0, 54.0, '6m'],
    [144.0, 148.0, '2m'],
    [430.0, 450.0, '70cm'],
  ];
  for (const [lo, hi, name] of ranges) {
    if (mhz >= lo && mhz <= hi) return name;
  }
  return `${Number(mhz.toFixed(3))}MHz`;
}

function isAdif(text: string): boolean {
  return /<EOR\s*>/i.test(text) || /<CALL:\d+/i.test(text);
}

export function parseAdif(text: string): LogParseResult {
  const result: LogParseResult = { format: 'adif', records: [], qsoCount: 0, duplicates: 0, issues: [], dates: [] };
  const chunks = text.split(/<EOR\s*>/i);
  const seen = new Set<string>();
  chunks.forEach((chunk, idx) => {
    if (!/<[A-Z_]+(?::\d+)?\s*>/i.test(chunk)) return;
    const fields: Record<string, string> = {};
    const re = /<([A-Z_]+)(?::\d+(?::[A-Z])?)?\s*>\s*([^<]*)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(chunk)) !== null) {
      const key = m[1].toUpperCase();
      const value = m[2].trim();
      if (key === 'EOR' || key === 'EOH') continue;
      fields[key] = value;
    }
    const rowNo = idx + 1;
    const call = (fields.CALL ?? '').trim().toUpperCase();
    const date = normalizeQsoDate(fields.QSO_DATE ?? '');
    const time = normalizeTimeOn(fields.TIME_ON ?? '');
    const band = (fields.BAND ?? '').trim().toUpperCase();
    const mode = (fields.SUBMODE ?? fields.MODE ?? '').trim().toUpperCase();
    const park = (fields.SIG_INFO ?? fields.MY_SIG_INFO ?? '').trim().toUpperCase();
    if (!call || !date || !time || !band || !mode) {
      result.issues.push({ row: rowNo, message: 'ADIF QSO is missing CALL / QSO_DATE / TIME_ON / BAND / MODE' });
      return;
    }
    const key = `${call}|${mode}|${date}|${band}|${park}`;
    if (seen.has(key)) {
      result.duplicates += 1;
      return;
    }
    seen.add(key);
    result.records.push({ call, qso_date: date, time_on: time, band, mode, park_ref: park });
  });
  return finalize(result);
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',' || ch === ';' || ch === '\t') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/^\uFEFF/, '').replace(/[\s_\-]/g, '');
}

export function parseCsv(text: string): LogParseResult {
  const result: LogParseResult = { format: 'csv', records: [], qsoCount: 0, duplicates: 0, issues: [], dates: [] };
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) {
    result.issues.push({ row: 1, message: 'CSV log needs a header row and at least one QSO row' });
    return result;
  }
  const delimiter = lines[0].includes(';') ? ';' : lines[0].includes('\t') ? '\t' : ',';
  const headerCells = lines[0].split(delimiter).map((h) => normalizeHeader(h.trim().replace(/^"|"$/g, '')));
  const indexOf = (...names: string[]) => headerCells.findIndex((h) => names.includes(h));
  const idxCall = indexOf('call', 'callsign', 'call_sign', 'dxcall', 'worked', '呼号');
  const idxDate = indexOf('qsodate', 'qso_date', 'date', 'utcdate', '日期', 'qsodateutc');
  const idxTime = indexOf('timeon', 'time_on', 'time', 'utctime', 'timeutc', '时间');
  const idxBand = indexOf('band', '波段');
  const idxFreq = indexOf('freq', 'frequency', 'freqmhz', 'mhz', '频率');
  const idxMode = indexOf('mode', '模式');
  const idxPark = indexOf('sig_info', 'sig', 'park', 'parkref', 'siteref', 'ref', '场地', '参考编号');
  if (idxCall < 0 || idxDate < 0 || idxTime < 0 || idxMode < 0 || (idxBand < 0 && idxFreq < 0)) {
    result.issues.push({
      row: 1,
      message: 'CSV header needs CALL, QSO_DATE, TIME_ON, MODE and BAND (or FREQ) columns',
    });
    return result;
  }
  const seen = new Set<string>();
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    const rowNo = i + 1;
    const call = (cells[idxCall] ?? '').trim().toUpperCase();
    const date = normalizeQsoDate(cells[idxDate] ?? '');
    const time = normalizeTimeOn(cells[idxTime] ?? '');
    const bandRaw = idxBand >= 0 ? (cells[idxBand] ?? '').trim().toUpperCase() : '';
    const band = bandRaw || freqToBand(idxFreq >= 0 ? (cells[idxFreq] ?? '') : '');
    const mode = (cells[idxMode] ?? '').trim().toUpperCase();
    const park = idxPark >= 0 ? (cells[idxPark] ?? '').trim().toUpperCase() : '';
    if (!call || !date || !time || !band || !mode) {
      result.issues.push({ row: rowNo, message: 'Row is missing CALL / QSO_DATE / TIME_ON / BAND / MODE' });
      continue;
    }
    const key = `${call}|${mode}|${date}|${band}|${park}`;
    if (seen.has(key)) {
      result.duplicates += 1;
      continue;
    }
    seen.add(key);
    result.records.push({ call, qso_date: date, time_on: time, band, mode, park_ref: park });
  }
  return finalize(result);
}

function finalize(result: LogParseResult): LogParseResult {
  const dates = Array.from(new Set(result.records.map((r) => r.qso_date))).sort();
  return { ...result, qsoCount: result.records.length, dates };
}

export function parseLogText(filename: string, text: string): LogParseResult {
  const lower = filename.toLowerCase();
  const content = text.replace(/^\uFEFF/, '');
  if (isAdif(content)) return parseAdif(content);
  if (lower.endsWith('.csv') || lower.endsWith('.txt') || content.includes(',')) return parseCsv(content);
  return { format: 'unknown', records: [], qsoCount: 0, duplicates: 0, issues: [{ row: 0, message: 'Unsupported log format; use ADIF (.adi/.adif) or CSV' }], dates: [] };
}
