// Unduh data laporan (semua tiket yang dikirim dalam periode) sebagai CSV. Untuk Tim IT dan superadmin.
import { getSession } from '@/lib/auth';
import { TICKET_CHANNELS, TICKET_STATUS } from '@/lib/config';
import { csvResponse } from '@/lib/csv';
import { seeOther } from '@/lib/form';
import { readPeriod, reportRows } from '@/lib/reports';

export const dynamic = 'force-dynamic';

const SOURCE: Record<string, string> = { web: 'Formulir publik', google: 'Formulir publik (Google)', staff: 'Dicatat Tim IT' };

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return seeOther('/admin/login');
  if (session.role === 'requester') return new Response('Khusus Tim IT.', { status: 403 });
  const per = readPeriod(Object.fromEntries(new URL(req.url).searchParams));
  const rows = await reportRows(per);
  return csvResponse(`ithelp-laporan-${per.from}_${per.to}.csv`,
    ['nomor', 'dikirim', 'status', 'judul', 'kategori', 'prioritas', 'jenjang', 'pelapor', 'email pelapor', 'asal', 'lokasi', 'petugas',
      'tanggapan pertama', 'selesai', 'jam sampai tanggapan', 'jam sampai selesai', 'tepat target', 'nilai pelapor', 'komentar nilai'],
    rows.map((r) => [r.code, r.created_at, TICKET_STATUS[String(r.status)]?.[0] ?? r.status, r.subject, r.category, r.priority, r.level, r.requester,
      r.requester_email, (SOURCE[String(r.source)] ?? r.source) + (r.channel ? ' · ' + (TICKET_CHANNELS[String(r.channel)]?.[0] ?? r.channel) : ''), r.location, r.assignee,
      r.first_response_at, r.resolved_at, r.response_hours, r.resolve_hours, r.sla_met, r.rating, r.rating_note]));
}
