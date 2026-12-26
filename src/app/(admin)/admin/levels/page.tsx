// Pengaturan > Jenjang (khusus superadmin/PIN): daftar jenjang pelapor (KG, EL, JH, SH, Staff, ...) yang dipilih di
// formulir tiket. Tambah, ubah nama/urutan, hapus bila belum dipakai.
import { readReopen, requireStaff } from '@/lib/auth';
import { all } from '@/lib/db';
import { num } from '@/lib/util';
import { AdminPage, Csrf, DeleteForm, Empty, json } from '@/components/ui';

type L = { id: number; name: string; sort: number; tickets: number; open: number; users: number };

export default async function LevelsPage() {
  const session = await requireStaff('/admin/levels');
  const [levels, reopen] = await Promise.all([
    all<L>(`SELECT l.id, l.name::text AS name, l.sort,
        (SELECT count(*)::int FROM tickets t WHERE t.level_id = l.id) AS tickets,
        (SELECT count(*)::int FROM tickets t WHERE t.level_id = l.id AND t.status IN ('new', 'in_progress', 'waiting')) AS open,
        (SELECT count(*)::int FROM users u WHERE u.level_id = l.id) AS users
      FROM levels l ORDER BY l.sort, l.name`),
    readReopen<{ modal: string; data: unknown; error: string | null }>(),
  ]);
  const action = '/do/admin/levels';
  const nextSort = levels.reduce((m, l) => Math.max(m, l.sort), 0) + 1;
  return (
    <AdminPage title="Jenjang" active="/admin/levels" session={session}>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
        <p className="text-secondary mb-0" style={{ maxWidth: '42rem' }}>
          Jenjang dipilih pelapor di formulir tiket (opsional) dan tampil di detail tiket. Urutan menentukan susunan pilihan di
          formulir. Jenjang yang sudah dipakai tidak bisa dihapus, tetapi namanya bisa diganti.
        </p>
        <button className="btn btn-primary" type="button" data-edit={json({ sort: nextSort })} data-edit-target="#level-modal">
          <i className="ri-add-line me-1" aria-hidden="true" />Tambah Jenjang
        </button>
      </div>
      <div className="card">
        <div className="card-body">
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr><th style={{ width: '6rem' }}>Urutan</th><th>Nama</th><th className="text-end">Tiket</th><th className="text-end">Tiket aktif</th><th className="text-end">Aksi</th></tr>
              </thead>
              <tbody>
                {!levels.length ? <Empty cols={5}>Belum ada jenjang. Tambahkan dengan tombol Tambah Jenjang; selama kosong, pilihan jenjang tidak tampil di formulir tiket.</Empty> : null}
                {levels.map((l) => {
                  const used = l.tickets + l.users;
                  return (
                    <tr key={l.id}>
                      <td className="text-secondary">{l.sort}</td>
                      <td className="fw-semibold">{l.name}</td>
                      <td className="text-end">{l.tickets ? num(l.tickets) : <span className="text-secondary">0</span>}</td>
                      <td className="text-end">{num(l.open)}</td>
                      <td className="text-end text-nowrap">
                        <button className="btn btn-light btn-sm me-1" type="button" data-edit={json({ id: l.id, name: l.name, sort: l.sort })} data-edit-target="#level-modal" aria-label={'Ubah ' + l.name}>
                          <i className="ri-pencil-line" />
                        </button>
                        {used ? (
                          <button className="btn btn-light btn-sm" type="button" disabled title={'Dipakai ' + used + ' tiket/pengguna'} aria-label={l.name + ' tidak bisa dihapus: sudah dipakai'}>
                            <i className="ri-delete-bin-line" />
                          </button>
                        ) : (
                          <DeleteForm action={action} session={session} id={l.id} confirm={'Hapus jenjang ' + l.name + '?'} label={'Hapus ' + l.name} />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      {reopen?.modal === '#level-modal' ? <span hidden data-reopen="#level-modal" data-reopen-data={json(reopen.data ?? {})} data-reopen-error={reopen.error ?? ''} /> : null}
      <div className="modal fade" id="level-modal" tabIndex={-1} aria-labelledby="level-title" aria-hidden="true">
        <div className="modal-dialog modal-sm">
          <form className="modal-content" method="post" action={action}>
            <Csrf session={session} />
            <input type="hidden" name="id" value="" />
            <div className="modal-header">
              <h2 className="modal-title h5" id="level-title" data-title-add="Tambah Jenjang" data-title-edit="Ubah Jenjang">Jenjang</h2>
              <button type="button" className="btn-close" data-bs-dismiss="modal" aria-label="Tutup" />
            </div>
            <div className="modal-body">
              <div className="alert alert-danger d-none" data-form-error="" role="alert" />
              <div className="mb-3">
                <label className="form-label" htmlFor="level-name">Nama</label>
                <input className="form-control" id="level-name" name="name" maxLength={40} required placeholder="mis. SH atau Staff" />
              </div>
              <div className="mb-0">
                <label className="form-label" htmlFor="level-sort">Urutan</label>
                <input className="form-control" id="level-sort" name="sort" type="number" min={0} max={999} step={1} />
                <div className="form-text">Angka kecil tampil lebih dulu.</div>
              </div>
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
