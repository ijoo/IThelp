// Dashboard: Tim IT/superadmin melihat antrean dan beban tiket (+ kartu server untuk superadmin); pelapor melihat tiketnya.
import { requireStaff } from '@/lib/auth';
import { AdminPage, Csrf } from '@/components/ui';
import { requesterDashboard, staffDashboard } from '@/lib/helpdesk';
import { serverInfo } from '@/lib/server-info';
import { logProblems } from '@/lib/log';
import { value } from '@/lib/db';
import { RequesterDashboard, StaffDashboard } from './dashboard-modern';

export default async function Dashboard() {
  const session = await requireStaff('/admin');
  if (session.role === 'requester') {
    const [data, name] = await Promise.all([
      requesterDashboard(session.email!),
      value<string>("SELECT COALESCE(NULLIF(name, ''), split_part(email::text, '@', 1)) FROM users WHERE email = ?", [session.email]),
    ]);
    return (
      <AdminPage title="Beranda" active="/admin" session={session}>
        <RequesterDashboard name={name ?? ''} counts={data.counts} recent={data.recent} />
      </AdminPage>
    );
  }
  const pin = session.kind === 'pin';
  const [data, problems, server] = await Promise.all([
    staffDashboard(), pin ? logProblems(7, true) : Promise.resolve({ error: 0, warning: 0 }), pin ? serverInfo() : Promise.resolve(null),
  ]);
  const down = server ? server.services.filter((x) => x.state !== 'running' && x.state !== 'active' && !x.optional) : [];
  return (
    <AdminPage title="Dashboard" active="/admin" session={session}>
      {problems.error ? (
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <i className="ri-error-warning-line fs-5" />
          <div className="me-auto">Ada <strong>{problems.error} error baru</strong> dalam 7 hari terakhir (mis. backup / Google Drive / SSL gagal).</div>
          <a className="btn btn-sm btn-light" href="/admin/logs?level=error&days=7">Lihat log</a>
          <form method="post" action="/do/admin/logs">
            <Csrf session={session} />
            <input type="hidden" name="action" value="seen" />
            <input type="hidden" name="back" value="/admin" />
            <button className="btn btn-sm btn-light" type="submit" title="Sembunyikan sampai ada error baru"><i className="ri-close-line me-1" />Tutup</button>
          </form>
        </div>
      ) : null}
      {down.length ? (
        <div className="alert alert-danger d-flex align-items-center gap-2" role="alert">
          <i className="ri-server-line fs-5" />
          <div className="me-auto">Layanan server perlu dicek: <strong>{down.map((x) => x.label).join(', ')}</strong>. Lihat bagian Server.</div>
        </div>
      ) : null}
      <StaffDashboard data={data} server={server} admin={pin} />
    </AdminPage>
  );
}
