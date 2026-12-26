// Menu Tiket Saya (pelapor): daftar & detail tiket milik sendiri, balas Tim IT, konfirmasi selesai + penilaian, buka
// lagi bila masalah belum beres. Semua query difilter requester_id = akun yang login (jangan percaya id dari form/URL).
import { all, exec, insert, one, tx, value } from './db';
import { PER_PAGE, TICKET_STATUS } from './config';
import { cleanMultiline } from './helpdesk';
import { NOTE_MAX, TicketConflict } from './tickets';
import { InventoryError, clean, int, own, str } from './util';

export const MY_TABS: Record<string, { label: string; icon: string; statuses: string[] }> = {
  '': { label: 'Semua', icon: 'ri-list-check-2', statuses: [] },
  active: { label: 'Aktif', icon: 'ri-loader-2-line', statuses: ['new', 'in_progress', 'waiting'] },
  waiting: { label: 'Perlu jawaban saya', icon: 'ri-chat-history-line', statuses: ['waiting'] },
  done: { label: 'Selesai', icon: 'ri-checkbox-circle-line', statuses: ['resolved', 'closed'] },
};

export const RATING_LABEL = ['', 'Sangat kurang', 'Kurang', 'Cukup', 'Baik', 'Sangat baik'];

const ME = '(SELECT id FROM users WHERE email = ?)';

export type MyTicketRow = {
  id: number; code: string; subject: string; status: string; category: string | null; category_icon: string | null;
  created_at: string; updated_at: string; assignee: string | null; rating: number | null; replies: number;
};

export async function myTicketList(email: string, f: { tab: string; q: string }, page: number) {
  const where = [`t.requester_id = ${ME}`];
  const params: unknown[] = [email];
  const st = own(MY_TABS, f.tab) ? MY_TABS[f.tab].statuses : [];
  if (st.length) where.push(`t.status IN (${st.map(() => '?').join(', ')})`), params.push(...st);
  if (f.q) where.push("(t.code ILIKE '%' || ? || '%' OR t.subject ILIKE '%' || ? || '%')"), params.push(f.q, f.q);
  const w = where.join(' AND ');
  const [rows, total] = await Promise.all([
    all<MyTicketRow>(
      `SELECT t.id, t.code::text AS code, t.subject, t.status, c.name::text AS category, c.icon AS category_icon,
         to_char(t.created_at, 'YYYY-MM-DD HH24:MI') AS created_at, to_char(t.updated_at, 'YYYY-MM-DD HH24:MI') AS updated_at,
         COALESCE(NULLIF(a.name, ''), CASE WHEN a.id IS NOT NULL THEN 'Tim IT' END) AS assignee, t.rating,
         (SELECT count(*)::int FROM ticket_comments m WHERE m.ticket_id = t.id AND NOT m.internal) AS replies
       FROM tickets t LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN users a ON a.id = t.assignee_id
       WHERE ${w}
       ORDER BY (t.status = 'waiting') DESC, (t.status = 'resolved' AND t.rating IS NULL) DESC, t.updated_at DESC, t.id DESC
       LIMIT ${PER_PAGE} OFFSET ${(page - 1) * PER_PAGE}`, params),
    value<number>(`SELECT count(*)::int FROM tickets t WHERE ${w}`, params),
  ]);
  return { rows, total: total ?? 0 };
}

export async function myTicketCounts(email: string): Promise<Record<string, number>> {
  const r = await one<{ all: number; active: number; waiting: number; done: number }>(
    `SELECT count(*)::int AS all, count(*) FILTER (WHERE status IN ('new', 'in_progress', 'waiting'))::int AS active,
       count(*) FILTER (WHERE status = 'waiting')::int AS waiting, count(*) FILTER (WHERE status IN ('resolved', 'closed'))::int AS done
     FROM tickets WHERE requester_id = ${ME}`, [email]);
  return { '': r?.all ?? 0, active: r?.active ?? 0, waiting: r?.waiting ?? 0, done: r?.done ?? 0 };
}

export type MyTicket = {
  id: number; code: string; subject: string; description: string; status: string; version: string; public_token: string | null;
  category: string | null; category_icon: string | null; location: string; level: string | null; assignee: string | null;
  created_at: string; updated_at: string; resolved_at: string | null; closed_at: string | null;
  rating: number | null; rating_note: string; rated_at: string | null;
};

export type MyTimelineItem = { at: string; type: 'comment' | 'status'; body: string; author: string; mine: boolean };

export async function myTicket(email: string, id: number): Promise<{ t: MyTicket; timeline: MyTimelineItem[] } | null> {
  if (!id) return null;
  const t = await one<MyTicket>(
    `SELECT t.id, t.code::text AS code, t.subject, t.description, t.status, t.version::text AS version, t.public_token,
       c.name::text AS category, c.icon AS category_icon, COALESCE(NULLIF(t.location_text, ''), l.name::text, '') AS location,
       lv.name::text AS level, COALESCE(NULLIF(a.name, ''), CASE WHEN a.id IS NOT NULL THEN 'Tim IT' END) AS assignee,
       to_char(t.created_at, 'YYYY-MM-DD HH24:MI') AS created_at, to_char(t.updated_at, 'YYYY-MM-DD HH24:MI') AS updated_at,
       to_char(t.resolved_at, 'YYYY-MM-DD HH24:MI') AS resolved_at, to_char(t.closed_at, 'YYYY-MM-DD HH24:MI') AS closed_at,
       t.rating, t.rating_note, to_char(t.rated_at, 'YYYY-MM-DD HH24:MI') AS rated_at
     FROM tickets t LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN locations l ON l.id = t.location_id
     LEFT JOIN levels lv ON lv.id = t.level_id LEFT JOIN users a ON a.id = t.assignee_id
     WHERE t.id = ? AND t.requester_id = ${ME}`, [id, email]);
  if (!t) return null;
  // Pesan Tim IT dari login PIN tampil sebagai "Tim IT"; catatan internal tidak pernah ikut.
  const timeline = await all<MyTimelineItem>(
    `SELECT * FROM (
       SELECT to_char(m.created_at, 'YYYY-MM-DD HH24:MI') AS at, m.created_at AS ts, m.id, 'comment' AS type, m.body,
         CASE WHEN m.author_id = t.requester_id THEN 'Anda' WHEN m.author_id IS NULL THEN 'Tim IT' ELSE m.author_name END AS author,
         COALESCE(m.author_id = t.requester_id, false) AS mine
       FROM ticket_comments m JOIN tickets t ON t.id = m.ticket_id WHERE m.ticket_id = ? AND NOT m.internal
       UNION ALL
       SELECT to_char(e.created_at, 'YYYY-MM-DD HH24:MI'), e.created_at, e.id, 'status', e.new_value, '', false
       FROM ticket_events e WHERE e.ticket_id = ? AND e.kind = 'status'
     ) x ORDER BY ts, type DESC, id`, [id, id]);
  return { t, timeline };
}

export type MyTicketChange = {
  id: number; code: string; subject: string; token: string | null; action: 'reply' | 'reopen' | 'confirm' | 'rate';
  body: string; rating: number | null; requesterName: string; requesterEmail: string; assigneeEmail: string | null;
  oldStatus: string; newStatus: string;
};

/**
 * Aksi pelapor pada tiketnya sendiri. Form: id, version, action (reply | reopen | confirm | rate), body, rating, rating_note.
 * - reply: pesan untuk Tim IT (tiket aktif). Dari "Menunggu pelapor" otomatis kembali ke Diproses (atau Baru bila belum ada petugas).
 * - reopen: tiket Selesai dibuka lagi (pesan wajib) → Diproses/Baru.
 * - confirm: tiket Selesai dikonfirmasi beres → Ditutup + penilaian 1-5 (wajib) dan komentar.
 * - rate: tiket Ditutup oleh Tim IT yang belum dinilai.
 */
export async function myTicketAction(email: string, form: Record<string, unknown>): Promise<MyTicketChange> {
  const id = int(form.id);
  const action = str(form.action) as MyTicketChange['action'];
  if (!['reply', 'reopen', 'confirm', 'rate'].includes(action)) throw new InventoryError('Aksi tidak dikenal.');
  const body = cleanMultiline(form.body, NOTE_MAX + 1);
  if (body.length > NOTE_MAX) throw new InventoryError('Pesan paling banyak ' + NOTE_MAX + ' karakter.');
  const rating = int(form.rating);
  const ratingNote = clean(form.rating_note, 501);
  if (ratingNote.length > 500) throw new InventoryError('Komentar penilaian paling banyak 500 karakter.');
  const me = await one<{ id: number; name: string }>("SELECT id, COALESCE(NULLIF(name, ''), split_part(email::text, '@', 1)) AS name FROM users WHERE email = ? AND role = 'requester'", [email]);
  if (!me) throw new InventoryError('Akun pelapor tidak ditemukan.');

  return tx(async () => {
    const cur = await one<{ status: string; version: string; code: string; subject: string; public_token: string | null; assignee_id: number | null;
      assignee_email: string | null; rating: number | null; requester_email: string }>(
      `SELECT t.status, t.version::text AS version, t.code::text AS code, t.subject, t.public_token, t.assignee_id,
         CASE WHEN a.active AND a.role = 'agent' THEN a.email::text END AS assignee_email, t.rating,
         COALESCE(NULLIF(t.requester_email, ''), ?) AS requester_email
       FROM tickets t LEFT JOIN users a ON a.id = t.assignee_id
       WHERE t.id = ? AND t.requester_id = ? FOR UPDATE OF t`, [email, id, me.id]);
    if (!cur) throw new InventoryError('Tiket tidak ditemukan.');
    if (str(form.version) && str(form.version) !== cur.version) {
      throw new TicketConflict('Tiket ini baru saja diperbarui Tim IT. Baca perkembangan terbaru di bawah, lalu kirim lagi bila masih perlu. Pesan Anda tetap tersimpan di kotak isian.');
    }
    const label = (s: string) => TICKET_STATUS[s]?.[0] ?? s;
    const back = cur.assignee_id ? 'in_progress' : 'new';
    let next = cur.status;
    if (action === 'reply') {
      if (!['new', 'in_progress', 'waiting'].includes(cur.status)) throw new InventoryError('Tiket berstatus ' + label(cur.status) + ' tidak bisa dibalas. Bila masalahnya muncul lagi, pakai "Masih bermasalah" atau buat tiket baru.');
      if (!body) throw new InventoryError('Tulis pesan untuk Tim IT.');
      if (cur.status === 'waiting') next = back;
    } else if (action === 'reopen') {
      if (cur.status !== 'resolved') throw new InventoryError('Hanya tiket berstatus Selesai yang bisa dibuka lagi. Untuk tiket yang sudah ditutup, buat tiket baru.');
      if (body.length < 5) throw new InventoryError('Jelaskan singkat apa yang masih bermasalah agar Tim IT bisa melanjutkan.');
      next = back;
    } else {
      if (action === 'confirm' && cur.status !== 'resolved') throw new InventoryError('Tiket ini belum berstatus Selesai.');
      if (action === 'rate' && (cur.status !== 'closed' || cur.rating)) throw new InventoryError(cur.rating ? 'Tiket ini sudah dinilai.' : 'Tiket ini belum ditutup.');
      if (rating < 1 || rating > 5) throw new InventoryError('Pilih penilaian bintang 1 sampai 5.');
      if (action === 'confirm') next = 'closed';
    }
    const rate = action === 'confirm' || action === 'rate' ? rating : null;
    if (body) {
      await insert('INSERT INTO ticket_comments (ticket_id, author_id, author_name, author_email, body, internal) VALUES (?, ?, ?, ?, ?, false)',
        [id, me.id, me.name, email, body]);
    }
    if (next !== cur.status) {
      await exec("INSERT INTO ticket_events (ticket_id, kind, old_value, new_value, actor) VALUES (?, 'status', ?, ?, ?)", [id, cur.status, next, email]);
    }
    await exec(
      `UPDATE tickets SET status = ?, updated_at = localtimestamp(0), version = version + 1,
         resolved_at = CASE WHEN ? IN ('resolved', 'closed') THEN COALESCE(resolved_at, localtimestamp(0)) ELSE NULL END,
         closed_at = CASE WHEN ? = 'closed' THEN COALESCE(closed_at, localtimestamp(0)) ELSE NULL END,
         rating = COALESCE(?, rating),
         rating_note = CASE WHEN ?::int IS NULL THEN rating_note ELSE ? END,
         rated_at = CASE WHEN ?::int IS NULL THEN rated_at ELSE localtimestamp(0) END
       WHERE id = ?`,
      [next, next, next, rate, rate, ratingNote, rate, id]);
    return {
      id, code: cur.code, subject: cur.subject, token: cur.public_token, action, body, rating: rate,
      requesterName: me.name, requesterEmail: cur.requester_email, assigneeEmail: cur.assignee_email, oldStatus: cur.status, newStatus: next,
    };
  });
}

/** Tautkan tiket lama ke akun pelapor saat login Google (tiket dibuat Tim IT/formulir dengan email yang sama). */
export async function linkTicketsToUser(userId: number, email: string): Promise<number> {
  return exec("UPDATE tickets SET requester_id = ? WHERE requester_id IS NULL AND requester_email <> '' AND lower(requester_email) = lower(?)", [userId, email]);
}
