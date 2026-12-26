// Data helpdesk untuk Dashboard. Fungsi tiket lain (buat, tugaskan, tanggapi, tutup) ditambahkan saat menu Tiket dikerjakan.
import { all, one } from './db';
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
