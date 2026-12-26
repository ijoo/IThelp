// Tim IT: beban kerja petugas (tiket aktif, lewat target, selesai), status tersedia/cuti, dan penugasan otomatis per
// kategori untuk tiket dari formulir publik. Handler: '/admin/team'.
import { requireStaff } from '@/lib/auth';
import { assignmentRules, hoursText, teamLoad } from '@/lib/team';
import { fmtDateTime, num } from '@/lib/util';
import { AdminPage, Csrf } from '@/components/ui';

export default async function TeamPage() {
  const session = await requireStaff('/admin/team');
  const [{ agents, unassigned, unassignedOverdue }, rules] = await Promise.all([teamLoad(), assignmentRules()]);
  const active = agents.filter((a) => a.active);
  const maxOpen = Math.max(1, ...agents.map((a) => a.open));
  const totalOpen = agents.reduce((s, a) => s + a.open, 0) + unassigned;
  return (
    <AdminPage title="Tim IT" active="/admin/team" session={session}>
      <div className="row g-3 mb-3">
        {[
          ['ri-team-line', 'Petugas aktif', num(active.length), active.filter((a) => !a.available).length ? active.filter((a) => !a.available).length + ' sedang cuti' : 'semua tersedia', ''],
          ['ri-ticket-2-line', 'Tiket aktif', num(totalOpen), 'termasuk yang belum ditugaskan', '/admin/tickets'],
          ['ri-user-unfollow-line', 'Belum ditugaskan', num(unassigned), unassignedOverdue ? unassignedOverdue + ' lewat target' : 'tidak ada yang lewat target', '/admin/tickets-new?assignee=none'],
          ['ri-checkbox-circle-line', 'Selesai 7 hari', num(agents.reduce((s, a) => s + a.resolved_week, 0)), 'oleh seluruh Tim IT', '/admin/tickets-done'],
        ].map(([icon, label, value, hint, href]) => (
          <div className="col-6 col-xl-3" key={label}>
            <a className={'card h-100 text-decoration-none ip-team-stat' + (href ? '' : ' pe-none')} href={href || undefined}>
              <div className="card-body">
                <div className="small text-secondary"><i className={icon + ' me-1'} aria-hidden="true" />{label}</div>
                <div className="fs-3 fw-semibold ip-team-num">{value}</div>
                <div className="small text-secondary">{hint}</div>
              </div>
            </a>
          </div>
        ))}
      </div>

      <section className="card mb-3" aria-labelledby="team-load">
        <div className="card-header fw-semibold d-flex align-items-center" id="team-load">
          <i className="ri-bar-chart-horizontal-line me-1" aria-hidden="true" />Beban kerja petugas
          {session.kind === 'pin' ? <a className="ms-auto small fw-normal" href="/admin/users?role=agent">Kelola Tim IT</a> : null}
        </div>
        <div className="card-body">
          {!agents.length ? (
            <p className="text-secondary mb-0">Belum ada petugas Tim IT.{session.kind === 'pin' ? <> Daftarkan di <a href="/admin/users">Pengaturan &gt; Pengguna &amp; Peran</a>.</> : ' Superadmin mendaftarkannya di Pengaturan.'}</p>
          ) : (
            <div className="table-responsive">
              <table className="table align-middle mb-0 ip-team-table">
                <thead>
                  <tr>
                    <th>Petugas</th><th style={{ minWidth: '12rem' }}>Tiket aktif</th>
                    <th className="text-end">Lewat target</th><th className="text-end d-none d-md-table-cell">Selesai 7 hari</th>
                    <th className="text-end d-none d-lg-table-cell">Selesai 30 hari</th><th className="text-end d-none d-lg-table-cell">Rata-rata selesai</th>
                    <th className="text-end">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {agents.map((a) => (
                    <tr key={a.id} className={a.active ? '' : 'text-secondary'}>
                      <td>
                        <a className="fw-semibold text-reset" href={'/admin/tickets?assignee=' + a.id}>{a.name}</a>
                        <span className="d-block small text-secondary text-truncate" style={{ maxWidth: '16rem' }}>
                          {a.active ? (a.last_login_at ? 'Masuk ' + fmtDateTime(a.last_login_at) : 'Belum pernah masuk') : 'Akun nonaktif'}
                          {a.categories.length ? ' · ' + a.categories.join(', ') : ''}
                        </span>
                      </td>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <span className="ip-team-bar" role="img" aria-label={`${a.open} tiket aktif: ${a.new} baru, ${a.in_progress} diproses, ${a.waiting} menunggu pelapor`}
                            title={`${a.new} baru · ${a.in_progress} diproses · ${a.waiting} menunggu pelapor`}>
                            <span style={{ width: (a.open / maxOpen) * 100 + '%' }} />
                          </span>
                          <a className="fw-semibold ip-team-num text-reset" href={'/admin/tickets?assignee=' + a.id}>{num(a.open)}</a>
                        </div>
                        {a.open ? <span className="small text-secondary">{a.new} baru · {a.in_progress} diproses · {a.waiting} menunggu</span> : null}
                      </td>
                      <td className={'text-end ' + (a.overdue ? 'text-danger fw-semibold' : 'text-secondary')}>{num(a.overdue)}</td>
                      <td className="text-end d-none d-md-table-cell">{num(a.resolved_week)}</td>
                      <td className="text-end d-none d-lg-table-cell">{num(a.resolved_month)}</td>
                      <td className="text-end d-none d-lg-table-cell text-nowrap">{hoursText(a.avg_resolve_hours)}</td>
                      <td className="text-end text-nowrap">
                        {a.active ? (
                          <form className="d-inline" method="post" action="/do/admin/team">
                            <Csrf session={session} />
                            <input type="hidden" name="action" value="available" />
                            <input type="hidden" name="id" value={a.id} />
                            <button className={'btn btn-sm ' + (a.available ? 'btn-outline-success' : 'btn-outline-warning')} type="submit"
                              title={a.available ? 'Klik untuk menandai cuti (tidak menerima penugasan otomatis)' : 'Klik untuk menandai tersedia lagi'}>
                              <i className={(a.available ? 'ri-checkbox-circle-line' : 'ri-rest-time-line') + ' me-1'} aria-hidden="true" />{a.available ? 'Tersedia' : 'Cuti'}
                            </button>
                          </form>
                        ) : <span className="badge text-bg-light border">Nonaktif</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <form className="card" id="aturan" method="post" action="/do/admin/team" aria-labelledby="team-rules">
        <Csrf session={session} />
        <input type="hidden" name="action" value="rules" />
        <div className="card-header fw-semibold" id="team-rules"><i className="ri-route-line me-1" aria-hidden="true" />Penugasan otomatis per kategori</div>
        <div className="card-body">
          <p className="small text-secondary">
            Tiket baru dari formulir publik langsung ditugaskan ke petugas kategori itu (statusnya tetap Baru). Petugas yang
            sedang cuti atau nonaktif dilewati, jadi tiketnya masuk antrean "Belum ditugaskan".
          </p>
          <div className="row g-3">
            {rules.map((r) => (
              <div className="col-md-6 col-xl-4" key={r.id}>
                <label className="form-label" htmlFor={'rule-' + r.id}><i className={r.icon + ' me-1 text-secondary'} aria-hidden="true" />{r.name}</label>
                <select className="form-select" id={'rule-' + r.id} name={'cat_' + r.id} defaultValue={r.default_assignee_id ?? ''}>
                  <option value="">Tanpa penugasan otomatis</option>
                  {active.map((a) => <option key={a.id} value={a.id}>{a.name}{a.available ? '' : ' (cuti)'}</option>)}
                </select>
              </div>
            ))}
          </div>
        </div>
        <div className="card-footer">
          <button className="btn btn-primary" type="submit" disabled={!active.length}><i className="ri-save-line me-1" aria-hidden="true" />Simpan penugasan</button>
        </div>
      </form>
    </AdminPage>
  );
}
