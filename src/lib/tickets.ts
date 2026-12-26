// Menu Tiket (Tim IT dan superadmin): daftar dengan filter, detail, dan tindak lanjut (status, prioritas, petugas,
// pesan untuk pelapor, catatan internal). Setiap perubahan dicatat di ticket_events.
import { all, exec, insert, one, tx, value } from './db';
import { PER_PAGE, TICKET_STATUS } from './config';
import { PIN_ACTOR, type Session } from './auth';
import { cleanMultiline } from './helpdesk';
import { InventoryError, int, own, str } from './util';

/** Tab daftar tiket. 'done' = Selesai + Ditutup. */
export const TICKET_VIEWS = {
  all: { title: 'Semua Tiket', url: '/admin/tickets', statuses: [] as string[], icon: 'ri-list-check-2' },
  new: { title: 'Tiket Baru', url: '/admin/tickets-new', statuses: ['new'], icon: 'ri-inbox-line' },
  progress: { title: 'Tiket Diproses', url: '/admin/tickets-progress', statuses: ['in_progress'], icon: 'ri-loader-2-line' },
  waiting: { title: 'Menunggu Pelapor', url: '/admin/tickets-waiting', statuses: ['waiting'], icon: 'ri-chat-history-line' },
  done: { title: 'Tiket Selesai', url: '/admin/tickets-done', statuses: ['resolved', 'closed'], icon: 'ri-checkbox-circle-line' },
} as const;
export type TicketView = keyof typeof TICKET_VIEWS;

export const NOTE_MAX = 4000;

/** Tiket sudah diubah orang lain sejak halaman dibuka (form harus memakai data terbaru). */
export class TicketConflict extends InventoryError {}

export type TicketRow = {
  id: number; code: string; subject: string; status: string; created_at: string; updated_at: string;
  requester: string; category: string | null; category_icon: string | null; priority: string | null; priority_color: string | null;
  assignee: string | null; due_at: string | null; overdue: boolean; comments: number;
};

export type TicketFilter = { q: string; category: number; priority: number; assignee: string; sort: string };

const SORTS: Record<string, string> = {
  created: 't.created_at', '-created': 't.created_at DESC',
  updated: 't.updated_at', '-updated': 't.updated_at DESC',
  priority: 'p.sort NULLS FIRST, t.created_at', '-priority': 'p.sort DESC NULLS LAST, t.created_at',
  code: 't.code', '-code': 't.code DESC',
};

/** Batas target selesai (SLA): created_at + resolve_hours prioritas. Lewat target hanya untuk tiket yang masih aktif. */
const DUE = `CASE WHEN p.resolve_hours IS NOT NULL THEN t.created_at + p.resolve_hours * interval '1 hour' END`;

export async function ticketList(view: TicketView, f: TicketFilter, page: number, me: number | null) {
  const where: string[] = [];
  const params: unknown[] = [];
  const statuses = TICKET_VIEWS[view].statuses;
  if (statuses.length) where.push(`t.status IN (${statuses.map(() => '?').join(', ')})`), params.push(...statuses);
  if (f.q) {
    where.push(`(t.code ILIKE '%' || ? || '%' OR t.subject ILIKE '%' || ? || '%' OR t.requester_name ILIKE '%' || ? || '%'
      OR t.requester_email ILIKE '%' || ? || '%' OR r.name ILIKE '%' || ? || '%' OR r.email ILIKE '%' || ? || '%')`);
    params.push(f.q, f.q, f.q, f.q, f.q, f.q);
  }
  if (f.category) where.push('t.category_id = ?'), params.push(f.category);
  if (f.priority === -1) where.push('t.priority_id IS NULL');
  else if (f.priority) where.push('t.priority_id = ?'), params.push(f.priority);
  if (f.assignee === 'none') where.push('t.assignee_id IS NULL');
  else if (f.assignee === 'me' && me) where.push('t.assignee_id = ?'), params.push(me);
  else if (int(f.assignee)) where.push('t.assignee_id = ?'), params.push(int(f.assignee));
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  // Tiket baru: terlama dulu (antrean). Lainnya: terbaru diperbarui dulu.
  const order = (own(SORTS, f.sort) ? SORTS[f.sort] : null) ?? (view === 'new' ? 't.created_at' : 't.updated_at DESC');
  const from = `FROM tickets t LEFT JOIN users r ON r.id = t.requester_id LEFT JOIN users a ON a.id = t.assignee_id
    LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN priorities p ON p.id = t.priority_id`;
  const [rows, total] = await Promise.all([
    all<TicketRow>(
      `SELECT t.id, t.code::text AS code, t.subject, t.status,
         to_char(t.created_at, 'YYYY-MM-DD HH24:MI') AS created_at, to_char(t.updated_at, 'YYYY-MM-DD HH24:MI') AS updated_at,
         COALESCE(NULLIF(r.name, ''), NULLIF(t.requester_name, ''), r.email::text, '-') AS requester,
         c.name::text AS category, c.icon AS category_icon, p.name::text AS priority, p.color AS priority_color,
         COALESCE(NULLIF(a.name, ''), a.email::text) AS assignee,
         to_char(${DUE}, 'YYYY-MM-DD HH24:MI') AS due_at,
         (t.status IN ('new', 'in_progress', 'waiting') AND ${DUE} < localtimestamp) AS overdue,
         (SELECT count(*)::int FROM ticket_comments m WHERE m.ticket_id = t.id) AS comments
       ${from} ${w} ORDER BY ${order}, t.id DESC LIMIT ${PER_PAGE} OFFSET ${(page - 1) * PER_PAGE}`, params),
    value<number>(`SELECT count(*)::int ${from} ${w}`, params),
  ]);
  return { rows, total: total ?? 0 };
}

export async function ticketCounts(): Promise<Record<TicketView, number>> {
  const r = await one<Record<TicketView, number>>(`SELECT count(*)::int AS all,
    count(*) FILTER (WHERE status = 'new')::int AS new, count(*) FILTER (WHERE status = 'in_progress')::int AS progress,
    count(*) FILTER (WHERE status = 'waiting')::int AS waiting, count(*) FILTER (WHERE status IN ('resolved', 'closed'))::int AS done
    FROM tickets`);
  return r ?? { all: 0, new: 0, progress: 0, waiting: 0, done: 0 };
}

export async function ticketFilterOptions() {
  const [categories, priorities, agents] = await Promise.all([
    all<{ id: number; name: string }>('SELECT id, name::text AS name FROM categories ORDER BY sort, name'),
    all<{ id: number; name: string; color: string }>('SELECT id, name::text AS name, color FROM priorities ORDER BY sort, name'),
    all<{ id: number; name: string; email: string; active: boolean }>(
      "SELECT id, COALESCE(NULLIF(name, ''), email::text) AS name, email::text AS email, active FROM users WHERE role = 'agent' ORDER BY active DESC, name"),
  ]);
  return { categories, priorities, agents };
}

/** id pengguna Tim IT yang sedang login (null untuk superadmin PIN). */
export async function staffUserId(s: Session): Promise<number | null> {
  if (s.kind === 'pin' || !s.email) return null;
  return (await value<number>("SELECT id FROM users WHERE email = ? AND role = 'agent' AND active", [s.email])) ?? null;
}

export type TicketDetail = {
  id: number; code: string; subject: string; description: string; status: string; source: string; public_token: string | null;
  created_at: string; updated_at: string; version: string; first_response_at: string | null; resolved_at: string | null; closed_at: string | null;
  requester_id: number | null; requester: string; requester_email: string; requester_contact: string; level: string | null;
  category: string | null; category_icon: string | null; location: string;
  priority_id: number | null; priority: string | null; priority_color: string | null; due_at: string | null; overdue: boolean;
  assignee_id: number | null; assignee: string | null; assignee_email: string | null; mail_sent_at: string | null; created_by: string;
  creator: string; channel: string; rating: number | null; rating_note: string; rated_at: string | null;
};

export type TimelineItem =
  | { type: 'comment'; id: number; at: string; author: string; body: string; internal: boolean; from_requester: boolean }
  | { type: 'event'; id: number; at: string; author: string; kind: 'status' | 'assignee' | 'priority'; old: string; new: string };

export async function ticketDetail(id: number): Promise<{ t: TicketDetail; timeline: TimelineItem[] } | null> {
  if (!id) return null;
  const t = await one<TicketDetail>(
    `SELECT t.id, t.code::text AS code, t.subject, t.description, t.status, t.source, t.public_token,
       to_char(t.created_at, 'YYYY-MM-DD HH24:MI') AS created_at, to_char(t.updated_at, 'YYYY-MM-DD HH24:MI') AS updated_at,
       t.version::text AS version,
       to_char(t.first_response_at, 'YYYY-MM-DD HH24:MI') AS first_response_at, to_char(t.resolved_at, 'YYYY-MM-DD HH24:MI') AS resolved_at,
       to_char(t.closed_at, 'YYYY-MM-DD HH24:MI') AS closed_at,
       t.requester_id, COALESCE(NULLIF(r.name, ''), NULLIF(t.requester_name, ''), r.email::text, '-') AS requester,
       COALESCE(NULLIF(t.requester_email, ''), r.email::text, '') AS requester_email, t.requester_contact,
       lv.name::text AS level, c.name::text AS category, c.icon AS category_icon,
       COALESCE(NULLIF(t.location_text, ''), l.name::text, '') AS location,
       t.priority_id, p.name::text AS priority, p.color AS priority_color,
       to_char(${DUE}, 'YYYY-MM-DD HH24:MI') AS due_at, COALESCE(t.status IN ('new', 'in_progress', 'waiting') AND ${DUE} < localtimestamp, false) AS overdue,
       t.assignee_id, COALESCE(NULLIF(a.name, ''), a.email::text) AS assignee, a.email::text AS assignee_email,
       to_char(t.mail_sent_at, 'YYYY-MM-DD HH24:MI') AS mail_sent_at, t.created_by, t.channel,
       COALESCE((SELECT NULLIF(u.name, '') FROM users u WHERE u.email = t.created_by), t.created_by) AS creator,
       t.rating, t.rating_note, to_char(t.rated_at, 'YYYY-MM-DD HH24:MI') AS rated_at
     FROM tickets t LEFT JOIN users r ON r.id = t.requester_id LEFT JOIN users a ON a.id = t.assignee_id
     LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN priorities p ON p.id = t.priority_id
     LEFT JOIN locations l ON l.id = t.location_id LEFT JOIN levels lv ON lv.id = t.level_id
     WHERE t.id = ?`, [id]);
  if (!t) return null;
  const [comments, events] = await Promise.all([
    all<{ id: number; at: string; author: string; body: string; internal: boolean; from_requester: boolean }>(
      `SELECT m.id, to_char(m.created_at, 'YYYY-MM-DD HH24:MI:SS') AS at, m.author_name AS author, m.body, m.internal,
         COALESCE(m.author_id = t.requester_id, false) AS from_requester
       FROM ticket_comments m JOIN tickets t ON t.id = m.ticket_id WHERE m.ticket_id = ? ORDER BY m.created_at, m.id`, [id]),
    all<{ id: number; at: string; author: string; kind: 'status' | 'assignee' | 'priority'; old: string; new: string }>(
      `SELECT e.id, to_char(e.created_at, 'YYYY-MM-DD HH24:MI:SS') AS at, COALESCE(NULLIF(u.name, ''), e.actor) AS author, e.kind,
         e.old_value AS old, e.new_value AS new
       FROM ticket_events e LEFT JOIN users u ON u.email = e.actor WHERE e.ticket_id = ? ORDER BY e.created_at, e.id`, [id]),
  ]);
  const timeline: TimelineItem[] = [
    ...comments.map((c) => ({ type: 'comment' as const, ...c })),
    ...events.map((e) => ({ type: 'event' as const, ...e })),
  ].sort((a, b) => a.at.localeCompare(b.at) || (a.type === b.type ? a.id - b.id : a.type === 'event' ? -1 : 1));
  return { t, timeline };
}

/** Riwayat untuk halaman status publik: pesan untuk pelapor + perubahan status. Tanpa catatan internal. */
export async function publicTimeline(token: string) {
  return all<{ at: string; type: 'comment' | 'status'; body: string; author: string; from_requester: boolean }>(
    `SELECT * FROM (
       SELECT to_char(m.created_at, 'YYYY-MM-DD HH24:MI') AS at, m.created_at AS ts, m.id, 'comment' AS type, m.body,
         CASE WHEN m.author_name = ? THEN 'Tim IT' ELSE m.author_name END AS author, COALESCE(m.author_id = t.requester_id, false) AS from_requester
       FROM ticket_comments m JOIN tickets t ON t.id = m.ticket_id WHERE t.public_token = ? AND NOT m.internal
       UNION ALL
       SELECT to_char(e.created_at, 'YYYY-MM-DD HH24:MI'), e.created_at, e.id, 'status', e.new_value, '', false
       FROM ticket_events e JOIN tickets t ON t.id = e.ticket_id WHERE t.public_token = ? AND e.kind = 'status'
     ) x ORDER BY ts DESC, type DESC, id DESC LIMIT 100`, [PIN_ACTOR, token, token]);
}

export type TicketChange = {
  id: number; code: string; subject: string; token: string | null; category: string; requesterName: string; requesterEmail: string;
  oldStatus: string; newStatus: string; statusChanged: boolean; note: string; assignee: string | null; changes: string[];
};

function authorName(s: Session, agentName: string | null): string {
  return s.kind === 'pin' ? PIN_ACTOR : agentName || s.email || 'Tim IT';
}

/**
 * Simpan tindak lanjut tiket. Form: version (tickets.version saat halaman dibuka), status, priority_id, assignee_id,
 * note (pesan untuk pelapor), internal (catatan internal). Ditolak bila tiket sudah diubah orang lain sejak dibuka.
 */
export async function updateTicket(s: Session, form: Record<string, unknown>): Promise<TicketChange> {
  const id = int(form.id);
  const status = str(form.status);
  if (!own(TICKET_STATUS, status)) throw new InventoryError('Status tidak dikenal.');
  const priorityId = int(form.priority_id) || null;
  const assigneeId = int(form.assignee_id) || null;
  const note = cleanMultiline(form.note, NOTE_MAX + 1);
  const internal = cleanMultiline(form.internal, NOTE_MAX + 1);
  if (note.length > NOTE_MAX || internal.length > NOTE_MAX) throw new InventoryError('Pesan atau catatan paling banyak ' + NOTE_MAX + ' karakter.');
  const me = s.kind === 'pin' || !s.email ? null
    : await one<{ id: number; name: string }>("SELECT id, COALESCE(NULLIF(name, ''), email::text) AS name FROM users WHERE email = ?", [s.email]);
  const actor = s.kind === 'pin' ? PIN_ACTOR : s.email || '';
  const author = authorName(s, me?.name ?? null);

  return tx(async () => {
    const cur = await one<{ status: string; priority_id: number | null; assignee_id: number | null; version: string; code: string; subject: string;
      public_token: string | null; category: string | null; requester: string; requester_email: string; first_response_at: string | null }>(
      `SELECT t.status, t.priority_id, t.assignee_id, t.version::text AS version, t.code::text AS code, t.subject,
         t.public_token, c.name::text AS category, COALESCE(NULLIF(r.name, ''), NULLIF(t.requester_name, ''), r.email::text, '') AS requester,
         COALESCE(NULLIF(t.requester_email, ''), r.email::text, '') AS requester_email, t.first_response_at::text AS first_response_at
       FROM tickets t LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN users r ON r.id = t.requester_id
       WHERE t.id = ? FOR UPDATE OF t`, [id]);
    if (!cur) throw new InventoryError('Tiket tidak ditemukan.');
    if (str(form.version) && str(form.version) !== cur.version) {
      throw new TicketConflict('Tiket ini baru saja diubah orang lain. Status, prioritas, dan petugas di bawah sudah diperbarui; pesan dan catatan Anda tetap. Periksa lalu simpan lagi.');
    }
    if (status === 'waiting' && cur.status !== 'waiting' && !note) {
      throw new InventoryError('Status "Menunggu pelapor": tulis pesan untuk pelapor (apa yang perlu dijawab atau dikonfirmasi).');
    }
    if (priorityId && !(await value('SELECT 1 FROM priorities WHERE id = ?', [priorityId]))) throw new InventoryError('Prioritas tidak dikenal.');
    if (assigneeId && assigneeId !== cur.assignee_id && !(await value("SELECT 1 FROM users WHERE id = ? AND role = 'agent' AND active", [assigneeId]))) {
      throw new InventoryError('Petugas harus pengguna Tim IT yang aktif.');
    }
    const name = async (table: 'users' | 'priorities', v: number | null) => !v ? ''
      : (await value<string>(table === 'users' ? "SELECT COALESCE(NULLIF(name, ''), email::text) FROM users WHERE id = ?" : 'SELECT name::text FROM priorities WHERE id = ?', [v])) ?? '';
    const changes: string[] = [];
    const event = (kind: string, o: string, n: string) => exec('INSERT INTO ticket_events (ticket_id, kind, old_value, new_value, actor) VALUES (?, ?, ?, ?, ?)', [id, kind, o, n, actor]);
    if (status !== cur.status) {
      await event('status', cur.status, status);
      changes.push('status ' + TICKET_STATUS[cur.status]?.[0] + ' → ' + TICKET_STATUS[status][0]);
    }
    if (assigneeId !== cur.assignee_id) {
      const o = await name('users', cur.assignee_id), n = await name('users', assigneeId);
      await event('assignee', o, n);
      changes.push('petugas ' + (n || 'dilepas'));
    }
    if (priorityId !== cur.priority_id) {
      const o = await name('priorities', cur.priority_id), n = await name('priorities', priorityId);
      await event('priority', o, n);
      changes.push('prioritas ' + (n || 'dikosongkan'));
    }
    if (note) {
      await insert('INSERT INTO ticket_comments (ticket_id, author_id, author_name, author_email, body, internal) VALUES (?, ?, ?, ?, ?, false)',
        [id, me?.id ?? null, author, s.email ?? '', note]);
      changes.push('pesan untuk pelapor');
    }
    if (internal) {
      await insert('INSERT INTO ticket_comments (ticket_id, author_id, author_name, author_email, body, internal) VALUES (?, ?, ?, ?, ?, true)',
        [id, me?.id ?? null, author, s.email ?? '', internal]);
      changes.push('catatan internal');
    }
    if (!changes.length) throw new InventoryError('Tidak ada yang diubah.');
    // Waktu layanan: tanggapan pertama = pertama kali keluar dari "Baru" atau pesan pertama ke pelapor.
    // Selesai/Ditutup diisi saat masuk status itu dan dikosongkan bila tiket dibuka lagi.
    await exec(
      `UPDATE tickets SET status = ?, priority_id = ?, assignee_id = ?, updated_at = localtimestamp(0), version = version + 1,
         first_response_at = CASE WHEN first_response_at IS NULL AND (? <> 'new' OR ?) THEN localtimestamp(0) ELSE first_response_at END,
         resolved_at = CASE WHEN ? IN ('resolved', 'closed') THEN COALESCE(resolved_at, localtimestamp(0)) ELSE NULL END,
         closed_at = CASE WHEN ? = 'closed' THEN COALESCE(closed_at, localtimestamp(0)) ELSE NULL END
       WHERE id = ?`,
      [status, priorityId, assigneeId, status, note !== '', status, status, id]);
    return {
      id, code: cur.code, subject: cur.subject, token: cur.public_token, category: cur.category ?? '', requesterName: cur.requester,
      requesterEmail: cur.requester_email, oldStatus: cur.status, newStatus: status, statusChanged: status !== cur.status, note,
      assignee: (await name('users', assigneeId)) || null, changes,
    };
  });
}
