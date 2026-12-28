// Menu Laporan (Tim IT/superadmin): ringkasan tiket per periode, tren harian, rincian per kategori/jenjang/petugas/
// prioritas/saluran, dan data untuk ekspor CSV. Periode = tanggal tiket dikirim (created_at), kecuali "selesai" yang
// memakai resolved_at.
import { all, one } from './db';
import { TICKET_CHANNELS } from './config';
import { isDate, own } from './util';

export type Period = { from: string; to: string; preset: string; label: string };


function iso(d: Date): string {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export const PRESETS: Record<string, string> = {
  '7d': '7 hari terakhir', '30d': '30 hari terakhir', '90d': '90 hari terakhir',
  month: 'Bulan ini', lastmonth: 'Bulan lalu', year: 'Tahun ini',
};

/** Periode dari query string (preset menang; kosong = from/to). Bawaan: 30 hari terakhir. Rentang maks. 3 tahun. */
export function readPeriod(p: Record<string, string | undefined>, now = new Date()): Period {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // isDate: tanggal yang benar-benar ada (2026-02-30 / 2026-13-45 ditolak), bukan hanya polanya; kalau tidak, query ?::date gagal (500).
  if (!own(PRESETS, p.preset) && p.from && p.to && isDate(p.from) && isDate(p.to)) {
    let [from, to] = [p.from, p.to];
    if (from > to) [from, to] = [to, from];
    const min = iso(new Date(new Date(to + 'T00:00:00').getTime() - 3 * 366 * 86400000));
    if (from < min) from = min;
    return { from, to, preset: 'custom', label: 'Periode khusus' };
  }
  const preset = own(PRESETS, p.preset) ? p.preset! : '30d';
  const back = (days: number) => iso(new Date(today.getTime() - (days - 1) * 86400000));
  let from = back(30), to = iso(today);
  if (preset === '7d') from = back(7);
  if (preset === '90d') from = back(90);
  if (preset === 'month') from = iso(new Date(today.getFullYear(), today.getMonth(), 1));
  if (preset === 'lastmonth') {
    from = iso(new Date(today.getFullYear(), today.getMonth() - 1, 1));
    to = iso(new Date(today.getFullYear(), today.getMonth(), 0));
  }
  if (preset === 'year') from = iso(new Date(today.getFullYear(), 0, 1));
  return { from, to, preset, label: PRESETS[preset] };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export function fmtDay(d: string): string {
  const [y, m, day] = d.split('-');
  return Number(day) + ' ' + MONTHS[Number(m) - 1] + ' ' + y;
}

// Rentang: created_at >= from AND created_at < to + 1 hari.
const IN = (col: string) => `${col} >= ?::date AND ${col} < ?::date + 1`;
const DUE_OK = `t.resolved_at <= t.created_at + p.resolve_hours * interval '1 hour'`;
const HOURS = (a: string, b: string) => `round((avg(EXTRACT(EPOCH FROM ${a} - ${b})) / 3600)::numeric, 1)::float`;

export type Summary = {
  created: number; resolved: number; open_from_period: number; open_now: number;
  avg_response_hours: number | null; avg_resolve_hours: number | null; sla_total: number; sla_met: number;
  avg_rating: number | null; rated: number;
};

export type Breakdown = { key: string; name: string; icon?: string | null; created: number; resolved: number; open: number; avg_resolve_hours: number | null };

export async function reportData(per: Period) {
  const r = [per.from, per.to];
  const days = Math.round((new Date(per.to).getTime() - new Date(per.from).getTime()) / 86400000) + 1;
  const bucket = days > 400 ? 'month' : days > 92 ? 'week' : 'day';
  const [summary, series, byCategory, byLevel, byPriority, byAgent, bySource] = await Promise.all([
    one<Summary>(
      `SELECT
         (SELECT count(*)::int FROM tickets t WHERE ${IN('t.created_at')}) AS created,
         (SELECT count(*)::int FROM tickets t WHERE ${IN('t.resolved_at')}) AS resolved,
         (SELECT count(*)::int FROM tickets t WHERE ${IN('t.created_at')} AND t.status IN ('new', 'in_progress', 'waiting')) AS open_from_period,
         (SELECT count(*)::int FROM tickets t WHERE t.status IN ('new', 'in_progress', 'waiting')) AS open_now,
         (SELECT ${HOURS('t.first_response_at', 't.created_at')} FROM tickets t WHERE ${IN('t.created_at')} AND t.first_response_at IS NOT NULL) AS avg_response_hours,
         (SELECT ${HOURS('t.resolved_at', 't.created_at')} FROM tickets t WHERE ${IN('t.resolved_at')}) AS avg_resolve_hours,
         (SELECT count(*)::int FROM tickets t JOIN priorities p ON p.id = t.priority_id WHERE ${IN('t.resolved_at')} AND p.resolve_hours IS NOT NULL) AS sla_total,
         (SELECT count(*)::int FROM tickets t JOIN priorities p ON p.id = t.priority_id WHERE ${IN('t.resolved_at')} AND p.resolve_hours IS NOT NULL AND ${DUE_OK}) AS sla_met,
         (SELECT round(avg(t.rating)::numeric, 1)::float FROM tickets t WHERE ${IN('t.rated_at')}) AS avg_rating,
         (SELECT count(*)::int FROM tickets t WHERE ${IN('t.rated_at')}) AS rated`,
      [...r, ...r, ...r, ...r, ...r, ...r, ...r, ...r, ...r]),
    all<{ d: string; created: number; resolved: number }>(
      `SELECT to_char(g, 'YYYY-MM-DD') AS d,
         (SELECT count(*)::int FROM tickets t WHERE t.created_at >= g AND t.created_at < g + interval '1 ${bucket}' AND t.created_at < ?::date + 1) AS created,
         (SELECT count(*)::int FROM tickets t WHERE t.resolved_at >= g AND t.resolved_at < g + interval '1 ${bucket}' AND t.resolved_at < ?::date + 1) AS resolved
       FROM generate_series(date_trunc('${bucket}', ?::date), ?::date, interval '1 ${bucket}') g ORDER BY g`,
      [per.to, per.to, per.from, per.to]),
    breakdown(`c.id::text`, `COALESCE(c.name::text, 'Tanpa kategori')`, `LEFT JOIN categories c ON c.id = t.category_id`, r, `c.icon`, `min(c.sort)`),
    breakdown(`lv.id::text`, `COALESCE(lv.name::text, 'Tanpa jenjang')`, `LEFT JOIN levels lv ON lv.id = t.level_id`, r, null, `min(lv.sort)`),
    all<Breakdown & { color: string | null; sla_total: number; sla_met: number }>(
      `SELECT COALESCE(p.id::text, '') AS key, COALESCE(p.name::text, 'Belum diatur') AS name, min(p.color) AS color,
         count(*) FILTER (WHERE ${IN('t.created_at')})::int AS created,
         count(*) FILTER (WHERE ${IN('t.resolved_at')})::int AS resolved,
         count(*) FILTER (WHERE ${IN('t.created_at')} AND t.status IN ('new', 'in_progress', 'waiting'))::int AS open,
         round((avg(EXTRACT(EPOCH FROM t.resolved_at - t.created_at)) FILTER (WHERE ${IN('t.resolved_at')}) / 3600)::numeric, 1)::float AS avg_resolve_hours,
         count(*) FILTER (WHERE ${IN('t.resolved_at')} AND p.resolve_hours IS NOT NULL)::int AS sla_total,
         count(*) FILTER (WHERE ${IN('t.resolved_at')} AND p.resolve_hours IS NOT NULL AND ${DUE_OK})::int AS sla_met
       FROM tickets t LEFT JOIN priorities p ON p.id = t.priority_id
       WHERE ${IN('t.created_at')} OR ${IN('t.resolved_at')}
       GROUP BY p.id, p.name HAVING count(*) > 0 ORDER BY min(p.sort) NULLS LAST`,
      [...r, ...r, ...r, ...r, ...r, ...r, ...r, ...r]),
    breakdown(`a.id::text`, `COALESCE(NULLIF(a.name, ''), a.email::text, 'Belum ditugaskan')`, `LEFT JOIN users a ON a.id = t.assignee_id`, r, null, `count(*) FILTER (WHERE ${IN('t.resolved_at')}) DESC, 1`, r),
    all<{ source: string; channel: string; created: number }>(
      `SELECT t.source, t.channel, count(*)::int AS created FROM tickets t WHERE ${IN('t.created_at')} GROUP BY t.source, t.channel ORDER BY created DESC`, r),
  ]);
  const sources = bySource.map((s) => ({
    key: s.source + ':' + s.channel,
    name: s.source === 'google' ? 'Formulir publik (akun Google)' : s.source === 'web' ? 'Formulir publik (tanpa login)'
      : 'Dicatat Tim IT · ' + (TICKET_CHANNELS[s.channel]?.[0] ?? 'lainnya'),
    icon: s.source === 'staff' ? TICKET_CHANNELS[s.channel]?.[1] ?? 'ri-chat-3-line' : s.source === 'google' ? 'ri-google-line' : 'ri-global-line',
    created: s.created,
  }));
  return { summary: summary!, series, bucket, byCategory, byLevel, byPriority, byAgent, sources };
}

/** Rincian per dimensi: tiket masuk, selesai, masih aktif (dari periode ini), rata-rata waktu selesai. */
function breakdown(key: string, name: string, join: string, r: string[], icon: string | null, order: string, orderParams: string[] = []) {
  return all<Breakdown>(
    `SELECT COALESCE(${key}, '') AS key, ${name} AS name, ${icon ? `min(${icon})` : 'NULL'} AS icon,
       count(*) FILTER (WHERE ${IN('t.created_at')})::int AS created,
       count(*) FILTER (WHERE ${IN('t.resolved_at')})::int AS resolved,
       count(*) FILTER (WHERE ${IN('t.created_at')} AND t.status IN ('new', 'in_progress', 'waiting'))::int AS open,
       round((avg(EXTRACT(EPOCH FROM t.resolved_at - t.created_at)) FILTER (WHERE ${IN('t.resolved_at')}) / 3600)::numeric, 1)::float AS avg_resolve_hours
     FROM tickets t ${join}
     WHERE ${IN('t.created_at')} OR ${IN('t.resolved_at')}
     GROUP BY 1, 2 ORDER BY ${order}`,
    [...r, ...r, ...r, ...r, ...r, ...r, ...orderParams]);
}

/** Baris ekspor CSV: semua tiket yang dikirim dalam periode. */
export async function reportRows(per: Period) {
  return all<Record<string, string | number | null>>(
    `SELECT t.code::text AS code, to_char(t.created_at, 'YYYY-MM-DD HH24:MI') AS created_at, t.status, t.subject,
       COALESCE(c.name::text, '') AS category, COALESCE(p.name::text, '') AS priority, COALESCE(lv.name::text, '') AS level,
       COALESCE(NULLIF(r.name, ''), NULLIF(t.requester_name, ''), r.email::text, '') AS requester,
       COALESCE(NULLIF(t.requester_email, ''), r.email::text, '') AS requester_email, t.source, t.channel,
       COALESCE(NULLIF(t.location_text, ''), l.name::text, '') AS location,
       COALESCE(NULLIF(a.name, ''), a.email::text, '') AS assignee,
       to_char(t.first_response_at, 'YYYY-MM-DD HH24:MI') AS first_response_at, to_char(t.resolved_at, 'YYYY-MM-DD HH24:MI') AS resolved_at,
       round((EXTRACT(EPOCH FROM t.first_response_at - t.created_at) / 3600)::numeric, 1)::float AS response_hours,
       round((EXTRACT(EPOCH FROM t.resolved_at - t.created_at) / 3600)::numeric, 1)::float AS resolve_hours,
       CASE WHEN t.resolved_at IS NULL OR p.resolve_hours IS NULL THEN '' WHEN ${DUE_OK} THEN 'ya' ELSE 'tidak' END AS sla_met,
       t.rating, t.rating_note
     FROM tickets t LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN priorities p ON p.id = t.priority_id
     LEFT JOIN levels lv ON lv.id = t.level_id LEFT JOIN users r ON r.id = t.requester_id LEFT JOIN users a ON a.id = t.assignee_id
     LEFT JOIN locations l ON l.id = t.location_id
     WHERE ${IN('t.created_at')} ORDER BY t.created_at, t.id LIMIT 50000`, [per.from, per.to]);
}
