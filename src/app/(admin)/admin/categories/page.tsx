// Pengaturan > Kategori (khusus superadmin/PIN): kategori masalah yang dipilih pelapor di formulir tiket dan tampil di
// beranda publik / Basis Pengetahuan. Tambah, ubah nama/ikon/urutan, aktif/nonaktif, hapus bila belum dipakai.
import { readReopen, requireStaff } from '@/lib/auth';
import { all } from '@/lib/db';
import { CATEGORY_ICONS } from '@/lib/config';
import { num } from '@/lib/util';
import { AdminPage, Csrf, DeleteForm, Empty, json } from '@/components/ui';

type Cat = { id: number; name: string; icon: string; sort: number; active: boolean; tickets: number; open: number; articles: number };

export default async function CategoriesPage() {
  const session = await requireStaff('/admin/categories');
  const [cats, reopen] = await Promise.all([
    all<Cat>(`SELECT c.id, c.name::text AS name, c.icon, c.sort, c.active,
        (SELECT count(*)::int FROM tickets t WHERE t.category_id = c.id) AS tickets,
        (SELECT count(*)::int FROM tickets t WHERE t.category_id = c.id AND t.status IN ('new', 'in_progress', 'waiting')) AS open,
        (SELECT count(*)::int FROM kb_articles k WHERE k.category_id = c.id) AS articles
      FROM categories c ORDER BY c.active DESC, c.sort, c.name`),
    readReopen<{ modal: string; data: unknown; error: string | null }>(),
  ]);
  const action = '/do/admin/categories';
  const nextSort = cats.reduce((m, c) => Math.max(m, c.sort), 0) + 1;
  const activeCount = cats.filter((c) => c.active).length;
  return (
    <AdminPage title="Kategori" active="/admin/categories" session={session}>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
        <p className="text-secondary mb-0" style={{ maxWidth: '44rem' }}>
          Kategori masalah dipilih pelapor saat membuat tiket, dan tampil di beranda publik serta Basis Pengetahuan. Kategori
          nonaktif tidak tampil di formulir, tetapi tiket lamanya tetap utuh. Kategori yang sudah dipakai tidak bisa dihapus.
        </p>
        <button className="btn btn-primary" type="button" data-edit={json({ sort: nextSort, icon: 'ri-question-line' })} data-edit-target="#category-modal">
          <i className="ri-add-line me-1" aria-hidden="true" />Tambah Kategori
        </button>
      </div>
      <div className="card">
        <div className="card-body">
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr><th style={{ width: '6rem' }}>Urutan</th><th>Nama</th><th>Status</th><th className="text-end">Tiket</th><th className="text-end">Tiket aktif</th><th className="text-end d-none d-md-table-cell">Artikel</th><th className="text-end">Aksi</th></tr>
              </thead>
              <tbody>
                {!cats.length ? <Empty cols={7}>Belum ada kategori. Tambahkan minimal satu: pelapor wajib memilih kategori saat membuat tiket.</Empty> : null}
                {cats.map((c) => {
                  const used = c.tickets + c.articles;
                  const lastActive = c.active && activeCount <= 1;
                  return (
                    <tr key={c.id} className={c.active ? '' : 'text-secondary'}>
                      <td className="text-secondary">{c.sort}</td>
                      <td className="fw-semibold"><i className={c.icon + ' me-2 ip-cat-icon'} aria-hidden="true" />{c.name}</td>
                      <td>{c.active ? <span className="badge text-bg-success">Aktif</span> : <span className="badge text-bg-light border">Nonaktif</span>}</td>
                      <td className="text-end">{num(c.tickets)}</td>
                      <td className="text-end">{num(c.open)}</td>
                      <td className="text-end d-none d-md-table-cell">{num(c.articles)}</td>
                      <td className="text-end text-nowrap">
                        <button className="btn btn-light btn-sm me-1" type="button" data-edit={json({ id: c.id, name: c.name, icon: c.icon, sort: c.sort })} data-edit-target="#category-modal" aria-label={'Ubah ' + c.name}>
                          <i className="ri-pencil-line" />
                        </button>
                        <form className="d-inline" method="post" action={action}>
                          <Csrf session={session} />
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="action" value="toggle" />
                          <button className={'btn btn-sm me-1 ' + (c.active ? 'btn-outline-secondary' : 'btn-outline-success')} type="submit" disabled={lastActive}
                            title={lastActive ? 'Satu-satunya kategori aktif' : c.active ? 'Nonaktifkan: sembunyikan dari formulir tiket' : 'Aktifkan lagi'}
                            aria-label={(c.active ? 'Nonaktifkan ' : 'Aktifkan ') + c.name}>
                            <i className={c.active ? 'ri-eye-off-line' : 'ri-eye-line'} />
                          </button>
                        </form>
                        {used || lastActive ? (
                          <button className="btn btn-light btn-sm" type="button" disabled title={used ? 'Dipakai ' + used + ' tiket/artikel' : 'Satu-satunya kategori aktif'} aria-label={c.name + ' tidak bisa dihapus'}>
                            <i className="ri-delete-bin-line" />
                          </button>
                        ) : (
                          <DeleteForm action={action} session={session} id={c.id} confirm={'Hapus kategori ' + c.name + '?'} label={'Hapus ' + c.name} />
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
      {reopen?.modal === '#category-modal' ? <span hidden data-reopen="#category-modal" data-reopen-data={json(reopen.data ?? {})} data-reopen-error={reopen.error ?? ''} /> : null}
      <div className="modal fade" id="category-modal" tabIndex={-1} aria-labelledby="category-title" aria-hidden="true">
        <div className="modal-dialog">
          <form className="modal-content" method="post" action={action}>
            <Csrf session={session} />
            <input type="hidden" name="id" value="" />
            <div className="modal-header">
              <h2 className="modal-title h5" id="category-title" data-title-add="Tambah Kategori" data-title-edit="Ubah Kategori">Kategori</h2>
              <button type="button" className="btn-close" data-bs-dismiss="modal" aria-label="Tutup" />
            </div>
            <div className="modal-body">
              <div className="alert alert-danger d-none" data-form-error="" role="alert" />
              <div className="row g-3 mb-3">
                <div className="col-8">
                  <label className="form-label" htmlFor="category-name">Nama</label>
                  <input className="form-control" id="category-name" name="name" maxLength={40} required placeholder="mis. Proyektor & Audio" />
                </div>
                <div className="col-4">
                  <label className="form-label" htmlFor="category-sort">Urutan</label>
                  <input className="form-control" id="category-sort" name="sort" type="number" min={0} max={999} step={1} />
                </div>
              </div>
              <fieldset>
                <legend className="form-label fs-6 mb-1">Ikon</legend>
                <div className="ip-icon-pick" role="radiogroup">
                  {CATEGORY_ICONS.map(([icon, label]) => (
                    <span key={icon}>
                      <input type="radio" className="btn-check" name="icon" id={'cat-' + icon} value={icon} autoComplete="off" required />
                      <label className="btn" htmlFor={'cat-' + icon} title={label}><i className={icon} aria-hidden="true" /><span className="visually-hidden">{label}</span></label>
                    </span>
                  ))}
                </div>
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
