// Data helpdesk: Dashboard, tiket dari halaman publik, dan basis pengetahuan publik. Fungsi tiket lain (tugaskan,
// tanggapi, tutup) ditambahkan saat menu Tiket dikerjakan.
import { randomBytes } from 'node:crypto';
import { all, exec, one, tx, value } from './db';
import { OPEN_STATUS } from './config';

export type StatusCounts = { new: number; in_progress: number; waiting: number; resolved: number; closed: number; resolved_today: number; total: number };
export type TicketBrief = { id: number; code: string; subject: string; status: string; created_at: string; requester: string; category: string | null; priority: string | null; priority_color: string | null; assignee: string | null };

const COUNTS = `count(*) FILTER (WHERE status = 'new')::int AS new,
  count(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
  count(*) FILTER (WHERE status = 'waiting')::int AS waiting,
  count(*) FILTER (WHERE status = 'resolved')::int AS resolved,
  count(*) FILTER (WHERE status = 'closed')::int AS closed,
  count(*) FILTER (WHERE resolved_at >= current_date)::int AS resolved_today,
  count(*)::int AS total`;

const BRIEF = `SELECT t.id, t.code::text AS code, t.subject, t.status, to_char(t.created_at, 'YYYY-MM-DD HH24:MI') AS created_at,
  COALESCE(NULLIF(r.name, ''), r.email::text, NULLIF(t.requester_name, ''), '-') AS requester,
  c.name::text AS category, p.name::text AS priority, p.color AS priority_color,
  COALESCE(NULLIF(a.name, ''), a.email::text) AS assignee
  FROM tickets t
  LEFT JOIN users r ON r.id = t.requester_id LEFT JOIN users a ON a.id = t.assignee_id
  LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN priorities p ON p.id = t.priority_id`;

export async function staffDashboard() {
  const open = OPEN_STATUS.map((s) => `'${s}'`).join(', ');
  const [counts, unassigned, byCategory, agents, byPriority] = await Promise.all([
    one<StatusCounts>(`SELECT ${COUNTS} FROM tickets`),
    all<TicketBrief>(`${BRIEF} WHERE t.assignee_id IS NULL AND t.status IN (${open}) ORDER BY t.created_at LIMIT 6`),
    all<{ id: number; name: string; icon: string; open: number; month: number }>(
      `SELECT c.id, c.name::text AS name, c.icon,
         count(t.id) FILTER (WHERE t.status IN (${open}))::int AS open,
         count(t.id) FILTER (WHERE t.created_at >= current_date - 30)::int AS month
       FROM categories c LEFT JOIN tickets t ON t.category_id = c.id
       WHERE c.active GROUP BY c.id ORDER BY c.sort, c.name`),
    all<{ id: number; name: string; open: number; resolved_week: number }>(
      `SELECT u.id, COALESCE(NULLIF(u.name, ''), u.email::text) AS name,
         count(t.id) FILTER (WHERE t.status IN (${open}))::int AS open,
         count(t.id) FILTER (WHERE t.resolved_at >= current_date - 7)::int AS resolved_week
       FROM users u LEFT JOIN tickets t ON t.assignee_id = u.id
       WHERE u.role = 'agent' AND u.active GROUP BY u.id ORDER BY open DESC, name LIMIT 8`),
    all<{ id: number; name: string; color: string; open: number }>(
      `SELECT p.id, p.name::text AS name, p.color, count(t.id) FILTER (WHERE t.status IN (${open}))::int AS open
       FROM priorities p LEFT JOIN tickets t ON t.priority_id = p.id GROUP BY p.id ORDER BY p.sort DESC`),
  ]);
  return { counts: counts!, unassigned, byCategory, agents, byPriority };
}

export async function requesterDashboard(email: string) {
  const [counts, recent] = await Promise.all([
    one<StatusCounts>(`SELECT ${COUNTS} FROM tickets WHERE requester_id = (SELECT id FROM users WHERE email = ?)`, [email]),
    all<TicketBrief>(`${BRIEF} WHERE t.requester_id = (SELECT id FROM users WHERE email = ?) ORDER BY t.created_at DESC LIMIT 5`, [email]),
  ]);
  return { counts: counts!, recent };
}

// ---------------------------------------------------------------- tiket dari halaman publik (/lapor)

export const TICKET_LIMITS = { subject: 120, description: 4000, name: 80, contact: 40, email: 120, location: 80 };

export type TicketInput = {
  subject: string;
  description: string;
  category_id: number;
  level_id: number | null;
  location: string;
  requester_id: number | null;
  requester_name: string;
  requester_contact: string;
  requester_email: string;
  source: 'web' | 'google' | 'staff';
  created_by: string;
  // Hanya untuk tiket yang dibuat Tim IT (Buat Tiket): langsung dengan status/prioritas/petugas dan saluran.
  status?: 'new' | 'in_progress' | 'resolved';
  priority_id?: number | null;
  assignee_id?: number | null;
  channel?: string;
  /** Tiket dari formulir publik: tugaskan ke petugas bawaan kategori (bila Tim IT aktif dan tersedia). */
  auto_assign?: boolean;
};

/** Teks banyak baris: baris dirapikan, baris kosong berlebih dibuang, dipotong ke max karakter. */
export function cleanMultiline(v: unknown, max: number): string {
  const s = String(v ?? '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trimEnd()).join('\n')
    .replace(/\n{3,}/g, '\n\n').trim();
  return Array.from(s).slice(0, max).join('');
}

/** Nomor tiket berikutnya untuk bulan ini: HD-YYMM-NNNN. Harus di dalam tx() (advisory lock). */
async function nextTicketCode(): Promise<string> {
  const prefix = 'HD-' + (await value<string>("SELECT to_char(localtimestamp, 'YYMM')")) + '-';
  // Urut panjang dulu: max() teks menganggap HD-2612-9999 > HD-2612-10000 (nomor ke-10.000 dst. bentrok).
  const last = await value<string>("SELECT code::text FROM tickets WHERE code::text LIKE ? || '%' ORDER BY length(code::text) DESC, code::text DESC LIMIT 1", [prefix]);
  const n = last ? parseInt(last.slice(prefix.length), 10) + 1 : 1;
  return prefix + String(n).padStart(4, '0');
}

export async function createTicket(t: TicketInput): Promise<{ id: number; code: string; token: string }> {
  return tx(async () => {
    const code = await nextTicketCode();
    const token = randomBytes(18).toString('base64url');
    const locationId = t.location ? await value<number>('SELECT id FROM locations WHERE name = ? AND active', [t.location]) : null;
    const auto = t.auto_assign && !t.assignee_id
      ? await one<{ id: number; name: string }>(
        `SELECT u.id, COALESCE(NULLIF(u.name, ''), u.email::text) AS name FROM categories c JOIN users u ON u.id = c.default_assignee_id
         WHERE c.id = ? AND u.role = 'agent' AND u.active AND u.available`, [t.category_id])
      : null;
    if (auto) t = { ...t, assignee_id: auto.id };
    const row = await one<{ id: number }>(
      `INSERT INTO tickets (code, requester_id, requester_name, requester_contact, requester_email, category_id, level_id, location_id,
         location_text, subject, description, source, public_token, created_by, status, priority_id, assignee_id, channel,
         first_response_at, resolved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
         CASE WHEN ? <> 'new' THEN localtimestamp(0) END, CASE WHEN ? = 'resolved' THEN localtimestamp(0) END) RETURNING id`,
      [code, t.requester_id, t.requester_name, t.requester_contact, t.requester_email, t.category_id, t.level_id, locationId, t.location,
        t.subject, t.description, t.source, token, t.created_by, t.status ?? 'new', t.priority_id ?? null, t.assignee_id ?? null, t.channel ?? '',
        t.status ?? 'new', t.status ?? 'new'],
    );
    if (auto) {
      await exec("INSERT INTO ticket_events (ticket_id, kind, old_value, new_value, actor) VALUES (?, 'assignee', '', ?, 'Penugasan otomatis')", [row!.id, auto.name]);
    }
    return { id: row!.id, code, token };
  });
}

/**
 * Pembatas sederhana per kunci (mis. 'lapor:IP'): rateAllowed() mengecek apakah masih di bawah max dalam windowSec,
 * rateHit() menambah hitungan. Hanya kiriman yang berhasil yang dihitung, jadi salah isi formulir tidak menghabiskan jatah.
 */
export async function rateAllowed(key: string, max: number, windowSec: number): Promise<boolean> {
  const t = Math.floor(Date.now() / 1000);
  const row = await one<{ hits: number; window_start: number }>('SELECT hits, window_start FROM rate_limits WHERE key = ?', [key]);
  return !row || Number(row.window_start) + windowSec <= t || Number(row.hits) < max;
}

export async function rateHit(key: string, windowSec: number): Promise<void> {
  const t = Math.floor(Date.now() / 1000);
  await exec(
    `INSERT INTO rate_limits (key, hits, window_start) VALUES (?, 1, ?)
     ON CONFLICT (key) DO UPDATE SET
       hits = CASE WHEN rate_limits.window_start + ? <= ? THEN 1 ELSE rate_limits.hits + 1 END,
       window_start = CASE WHEN rate_limits.window_start + ? <= ? THEN ? ELSE rate_limits.window_start END`,
    [key, t, windowSec, t, windowSec, t, t],
  );
  if (Math.random() < 0.02) await exec('DELETE FROM rate_limits WHERE window_start < ?', [t - 86400]);
}

export type PublicTicket = {
  id: number; has_account: boolean; code: string; subject: string; description: string; status: string; created_at: string; updated_at: string;
  resolved_at: string | null; requester: string; category: string | null; location: string; assignee: string | null;
};

/** Tiket untuk halaman status /tiket/<token> (tautan rahasia; tanpa catatan internal). */
export async function ticketByToken(token: string): Promise<PublicTicket | null> {
  if (!/^[\w-]{20,40}$/.test(token)) return null;
  return one<PublicTicket>(
    `SELECT t.id, t.requester_id IS NOT NULL AS has_account, t.code::text AS code, t.subject, t.description, t.status,
       to_char(t.created_at, 'YYYY-MM-DD HH24:MI') AS created_at, to_char(t.updated_at, 'YYYY-MM-DD HH24:MI') AS updated_at,
       to_char(t.resolved_at, 'YYYY-MM-DD HH24:MI') AS resolved_at,
       COALESCE(NULLIF(r.name, ''), NULLIF(t.requester_name, ''), r.email::text, '-') AS requester,
       c.name::text AS category, COALESCE(NULLIF(t.location_text, ''), l.name::text, '') AS location,
       COALESCE(NULLIF(a.name, ''), CASE WHEN a.id IS NOT NULL THEN 'Tim IT' END) AS assignee
     FROM tickets t LEFT JOIN users r ON r.id = t.requester_id LEFT JOIN users a ON a.id = t.assignee_id
     LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN locations l ON l.id = t.location_id
     WHERE t.public_token = ?`, [token]);
}

export async function formOptions() {
  const [categories, levels, locations] = await Promise.all([
    all<{ id: number; name: string; icon: string }>('SELECT id, name::text AS name, icon FROM categories WHERE active ORDER BY sort, name'),
    all<{ id: number; name: string }>('SELECT id, name::text AS name FROM levels ORDER BY sort, name'),
    all<{ name: string; building: string }>('SELECT name::text AS name, building FROM locations WHERE active ORDER BY name'),
  ]);
  return { categories, levels, locations };
}

// ---------------------------------------------------------------- basis pengetahuan (publik: hanya yang terbit)

export type KbBrief = { id: number; title: string; excerpt: string; category: string | null; icon: string | null; updated_at: string };

export async function kbList(q = '', categoryId = 0, limit = 50): Promise<KbBrief[]> {
  const where = ['k.published'];
  const params: unknown[] = [];
  if (q) { where.push("(k.title ILIKE '%' || ? || '%' OR k.body ILIKE '%' || ? || '%')"); params.push(q, q); }
  if (categoryId) { where.push('k.category_id = ?'); params.push(categoryId); }
  return all<KbBrief>(
    `SELECT k.id, k.title, left(regexp_replace(k.body, '\\s+', ' ', 'g'), 180) AS excerpt, c.name::text AS category, c.icon,
       to_char(k.updated_at, 'YYYY-MM-DD') AS updated_at
     FROM kb_articles k LEFT JOIN categories c ON c.id = k.category_id
     WHERE ${where.join(' AND ')} ORDER BY k.updated_at DESC LIMIT ${Math.max(1, Math.min(limit, 200))}`, params);
}

export async function kbArticle(id: number) {
  if (!id) return null;
  return one<{ id: number; title: string; body: string; category: string | null; category_id: number | null; author: string; updated_at: string }>(
    `SELECT k.id, k.title, k.body, c.name::text AS category, k.category_id, k.author, to_char(k.updated_at, 'YYYY-MM-DD') AS updated_at
     FROM kb_articles k LEFT JOIN categories c ON c.id = k.category_id WHERE k.id = ? AND k.published`, [id]);
}
