// Pengaturan > Pengguna & Peran (khusus superadmin/PIN). Tim IT didaftarkan di sini; pelapor dibuat otomatis saat
// pertama kali masuk dengan email sekolah, dan bisa dinonaktifkan atau dijadikan Tim IT.
import { googleConfig, googleReady, readReopen, requireStaff } from '@/lib/auth';
import { all } from '@/lib/db';
import { fmtDateTime } from '@/lib/util';
import { AdminPage, Csrf, Empty, json } from '@/components/ui';
import { GOOGLE_ROLES, ROLES } from '@/lib/config';

type U = { id: number; email: string; name: string; role: 'agent' | 'requester'; active: boolean; created_at: string; last_login_at: string | null };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const session = await requireStaff('/admin/users');
  const sp = await searchParams;
  const filter = sp.role === 'agent' || sp.role === 'requester' ? sp.role : '';
  const [users, ready, cfg, reopen] = await Promise.all([
    all<U>(`SELECT id, email::text AS email, name, role, active, created_at, last_login_at FROM users
      ${filter ? 'WHERE role = ?' : ''} ORDER BY role, active DESC, email LIMIT 1000`, filter ? [filter] : []),
    googleReady(), googleConfig(), readReopen<{ modal: string; data: unknown; error: string | null }>(),
  ]);
  const action = '/do/admin/users';
  const tab = (r: string, label: string) => (
    <li className="nav-item"><a className={'nav-link' + (filter === r ? ' active' : '')} href={'/admin/users' + (r ? '?role=' + r : '')}>{label}</a></li>
  );
  return (
    <AdminPage title="Pengguna & Peran" active="/admin/users" session={session}>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
        <div className="text-secondary">
          <p className="mb-1">Semua pengguna masuk dengan akun Google sekolah:</p>
          <ul className="mb-0 small">
            <li><strong>{ROLES.agent.label}</strong>: {ROLES.agent.desc} Didaftarkan di sini.</li>
            <li><strong>{ROLES.requester.label}</strong>: {ROLES.requester.desc} Akun dibuat otomatis saat pertama kali masuk.</li>
            <li><strong>{ROLES.superadmin.label}</strong>: {ROLES.superadmin.desc}</li>
          </ul>
        </div>
        <button className="btn btn-primary" type="button" data-edit={json({ role: 'agent' })} data-edit-target="#user-modal"><i className="ri-user-add-line me-1" />Tambah Tim IT</button>
      </div>
      {!ready ? (
        <div className="alert alert-warning d-flex gap-2"><i className="ri-error-warning-line" /><div>Login Google belum diatur, jadi Tim IT dan pelapor belum bisa masuk. Buka <a href="/admin/google">Login Google</a>.</div></div>
      ) : null}
      <ul className="nav nav-pills mb-3">{tab('', 'Semua')}{tab('agent', ROLES.agent.label)}{tab('requester', ROLES.requester.label)}</ul>
      <div className="card">
        <div className="card-body">
          <div className="table-responsive">
            <table className="table align-middle mb-0" data-ip-table="">
              <thead><tr><th data-sortable="">Email</th><th data-sortable="">Nama</th><th data-sortable="">Peran</th><th data-sortable="">Status</th><th data-sortable="">Terdaftar</th><th data-sortable="">Terakhir masuk</th><th className="text-end">Aksi</th></tr></thead>
              <tbody>
                {!users.length ? <Empty cols={7}>Belum ada pengguna. Daftarkan email Tim IT dengan tombol Tambah Tim IT; pelapor muncul di sini setelah masuk pertama kali.</Empty> : null}
                {users.map((u) => (
                  <tr key={u.id} className={u.active ? '' : 'text-secondary'}>
                    <td>{u.email}</td>
                    <td>{u.name}</td>
                    <td data-sort={u.role}><span className={'badge ' + (u.role === 'agent' ? 'text-bg-info' : 'text-bg-secondary')}>{ROLES[u.role].label}</span></td>
                    <td data-sort={u.active ? 1 : 0}>{u.active ? <span className="badge text-bg-success">Aktif</span> : <span className="badge text-bg-light border">Nonaktif</span>}</td>
                    <td className="text-nowrap" data-sort={u.created_at}>{fmtDateTime(u.created_at)}</td>
                    <td className="text-nowrap" data-sort={u.last_login_at ?? ''}>{u.last_login_at ? fmtDateTime(u.last_login_at) : <span className="text-secondary">Belum pernah</span>}</td>
                    <td className="text-end text-nowrap">
                      <button className="btn btn-light btn-sm me-1" type="button" data-edit={json({ id: u.id, email: u.email, name: u.name, role: u.role })} data-edit-target="#user-modal" aria-label={'Ubah ' + u.email}><i className="ri-pencil-line" /></button>
                      <form className="d-inline" method="post" action={action}>
                        <Csrf session={session} />
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="action" value="toggle" />
                        <button className={'btn btn-sm ' + (u.active ? 'btn-outline-danger' : 'btn-outline-success')} type="submit"
                          title={u.active ? 'Nonaktifkan: tidak bisa masuk dan langsung keluar' : 'Aktifkan lagi'} aria-label={(u.active ? 'Nonaktifkan ' : 'Aktifkan ') + u.email}>
                          <i className={u.active ? 'ri-user-forbid-line' : 'ri-user-follow-line'} />
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      {reopen?.modal === '#user-modal' ? <span hidden data-reopen="#user-modal" data-reopen-data={json(reopen.data ?? {})} data-reopen-error={reopen.error ?? ''} /> : null}
      <div className="modal fade" id="user-modal" tabIndex={-1} aria-labelledby="user-title" aria-hidden="true">
        <div className="modal-dialog">
          <form className="modal-content" method="post" action={action}>
            <Csrf session={session} />
            <input type="hidden" name="id" value="" />
            <div className="modal-header">
              <h2 className="modal-title h5" id="user-title" data-title-add="Tambah Pengguna" data-title-edit="Ubah Pengguna">Pengguna</h2>
              <button type="button" className="btn-close" data-bs-dismiss="modal" aria-label="Tutup" />
            </div>
            <div className="modal-body">
              <div className="alert alert-danger d-none" data-form-error="" role="alert" />
              <div className="mb-3">
                <label className="form-label" htmlFor="user-email">Email Google sekolah</label>
                <input className="form-control" id="user-email" name="email" type="email" maxLength={120} required placeholder={'nama@' + (cfg.domains[0] ?? 'sekolah.sch.id')} />
                {cfg.domains.length ? <div className="form-text">Hanya email @{cfg.domains.join(', @')}.</div> : null}
              </div>
              <div className="mb-3">
                <label className="form-label" htmlFor="user-name">Nama <span className="text-secondary">(opsional)</span></label>
                <input className="form-control" id="user-name" name="name" maxLength={80} />
              </div>
              <fieldset className="mb-0">
                <legend className="form-label fs-6 mb-1">Peran</legend>
                {GOOGLE_ROLES.map((r) => (
                  <div className="form-check mb-1" key={r}>
                    <input className="form-check-input" type="radio" name="role" id={'user-role-' + r} value={r} defaultChecked={r === 'agent'} />
                    <label className="form-check-label" htmlFor={'user-role-' + r}><strong>{ROLES[r].label}</strong> <span className="small text-secondary">{ROLES[r].desc}</span></label>
                  </div>
                ))}
              </fieldset>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-light" data-bs-dismiss="modal">Batal</button>
              <button type="submit" className="btn btn-primary">Simpan</button>
            </div>
          </form>
        </div>
      </div>
    </AdminPage>
  );
}
