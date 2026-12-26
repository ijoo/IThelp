// Menu Tim IT: beban kerja per petugas, status tersedia/cuti, dan penugasan otomatis per kategori.
import { all } from './db';

export type AgentLoad = {
  id: number; name: string; email: string; active: boolean; available: boolean; last_login_at: string | null;
  open: number; new: number; in_progress: number; waiting: number; overdue: number;
  resolved_week: number; resolved_month: number; avg_resolve_hours: number | null; categories: string[];
};

/** Semua Tim IT aktif, ditambah yang nonaktif tetapi masih memegang tiket aktif. */
export async function teamLoad(): Promise<{ agents: AgentLoad[]; unassigned: number; unassignedOverdue: number }> {
  const agents = await all<AgentLoad & { categories: string | null }>(
    `SELECT u.id, COALESCE(NULLIF(u.name, ''), u.email::text) AS name, u.email::text AS email, u.active, u.available,
       to_char(u.last_login_at, 'YYYY-MM-DD HH24:MI') AS last_login_at,
       count(t.id) FILTER (WHERE t.status IN ('new', 'in_progress', 'waiting'))::int AS open,
       count(t.id) FILTER (WHERE t.status = 'new')::int AS new,
       count(t.id) FILTER (WHERE t.status = 'in_progress')::int AS in_progress,
       count(t.id) FILTER (WHERE t.status = 'waiting')::int AS waiting,
       count(t.id) FILTER (WHERE t.status IN ('new', 'in_progress', 'waiting') AND p.resolve_hours IS NOT NULL
         AND t.created_at + p.resolve_hours * interval '1 hour' < localtimestamp)::int AS overdue,
       count(t.id) FILTER (WHERE t.resolved_at >= localtimestamp - interval '7 days')::int AS resolved_week,
       count(t.id) FILTER (WHERE t.resolved_at >= localtimestamp - interval '30 days')::int AS resolved_month,
       round((avg(EXTRACT(EPOCH FROM t.resolved_at - t.created_at)) FILTER (WHERE t.resolved_at >= localtimestamp - interval '30 days') / 3600)::numeric, 1)::float AS avg_resolve_hours,
       (SELECT string_agg(c.name::text, '|' ORDER BY c.sort) FROM categories c WHERE c.default_assignee_id = u.id AND c.active) AS categories
     FROM users u LEFT JOIN tickets t ON t.assignee_id = u.id LEFT JOIN priorities p ON p.id = t.priority_id
     WHERE u.role = 'agent'
     GROUP BY u.id
     HAVING u.active OR count(t.id) FILTER (WHERE t.status IN ('new', 'in_progress', 'waiting')) > 0
     ORDER BY u.active DESC, open DESC, name`);
  const un = await all<{ n: number; overdue: number }>(
    `SELECT count(*)::int AS n, count(*) FILTER (WHERE p.resolve_hours IS NOT NULL AND t.created_at + p.resolve_hours * interval '1 hour' < localtimestamp)::int AS overdue
     FROM tickets t LEFT JOIN priorities p ON p.id = t.priority_id WHERE t.assignee_id IS NULL AND t.status IN ('new', 'in_progress', 'waiting')`);
  return {
    agents: agents.map((a) => ({ ...a, categories: a.categories ? a.categories.split('|') : [] })),
    unassigned: un[0]?.n ?? 0,
    unassignedOverdue: un[0]?.overdue ?? 0,
  };
}

export async function assignmentRules() {
  return all<{ id: number; name: string; icon: string; default_assignee_id: number | null }>(
    'SELECT id, name::text AS name, icon, default_assignee_id FROM categories WHERE active ORDER BY sort, name');
}

/** Format jam rata-rata: "3,5 jam" / "2,1 hari". */
export function hoursText(h: number | null): string {
  if (h === null || h === undefined) return '-';
  if (h < 48) return h.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jam';
  return (h / 24).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' hari';
}
