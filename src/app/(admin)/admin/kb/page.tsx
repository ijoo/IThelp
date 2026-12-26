// Basis Pengetahuan (Tim IT): daftar artikel solusi/FAQ, cari & filter, terbitkan/sembunyikan. Yang terbit tampil di /kb.
import { requireStaff } from '@/lib/auth';
import { all } from '@/lib/db';
import { kbAdminList } from '@/lib/kb-admin';
import { pageNumber, qs, readParams, type SearchParams } from '@/lib/page';
import { fmtDateTime, int, num } from '@/lib/util';
import { AdminPage, Csrf, Empty, Pager } from '@/components/ui';

export default async function KbAdminPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireStaff('/admin/kb');
  const p = await readParams(searchParams);
  const f = { q: (p.q ?? '').trim().slice(0, 80), status: p.status === 'published' || p.status === 'draft' ? p.status : '', category: int(p.category) };
  const page = pageNumber(p);
  const [{ rows, total, counts }, categories] = await Promise.all([
    kbAdminList(f, page),
    all<{ id: number; name: string }>('SELECT id, name::text AS name FROM categories ORDER BY sort, name'),
  ]);
  const query = { q: f.q, status: f.status, category: f.category || '' };
  const tab = (s: string, label: string, n: number) => (
    <li className="nav-item"><a className={'nav-link' + (f.status === s ? ' active' : '')} href={'/admin/kb' + qs({ ...query, status: s })}>{label} <span className="badge rounded-pill ms-1 ip-tk-count">{num(n)}</span></a></li>
  );
  return (
    <AdminPage title="Basis Pengetahuan" active="/admin/kb" session={session}>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
        <p className="text-secondary mb-0" style={{ maxWidth: '44rem' }}>
          Artikel solusi dan FAQ untuk guru/staf. Artikel yang <strong>terbit</strong> tampil di <a href="/kb" target="_blank" rel="noopener">halaman publik</a> dan
          disarankan saat pelapor membuat tiket; draf hanya terlihat Tim IT.
        </p>
        <a className="btn btn-primary" href="/admin/kb/new"><i className="ri-quill-pen-line me-1" aria-hidden="true" />Tulis Artikel</a>
      </div>
      <ul className="nav nav-pills ip-tk-tabs mb-3">{tab('', 'Semua', counts.all)}{tab('published', 'Terbit', counts.published)}{tab('draft', 'Draf', counts.draft)}</ul>
      <form className="card mb-3" method="get" action="/admin/kb" role="search">
        <input type="hidden" name="status" value={f.status} />
        <div className="card-body row g-2 align-items-end">
          <div className="col-md-6">
            <label className="form-label small mb-1" htmlFor="kb-q">Cari</label>
            <input className="form-control" id="kb-q" name="q" type="search" defaultValue={f.q} maxLength={80} placeholder="Judul atau isi artikel" />
          </div>
          <div className="col-8 col-md-4">
            <label className="form-label small mb-1" htmlFor="kb-cat-f">Kategori</label>
            <select className="form-select" id="kb-cat-f" name="category" defaultValue={f.category || ''}>
              <option value="">Semua</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="col-4 col-md-2 d-grid"><button className="btn btn-primary" type="submit"><i className="ri-search-line me-1" aria-hidden="true" />Cari</button></div>
        </div>
      </form>
      <div className="card">
        <div className="card-body">
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead><tr><th>Judul</th><th className="d-none d-md-table-cell">Kategori</th><th>Status</th><th className="d-none d-lg-table-cell">Diperbarui</th><th className="text-end">Aksi</th></tr></thead>
              <tbody>
                {!rows.length ? (
                  <Empty cols={5}>{f.q || f.category || f.status ? <>Tidak ada artikel yang cocok. <a href="/admin/kb">Hapus filter</a></> : <>Belum ada artikel. <a href="/admin/kb/new">Tulis artikel pertama</a>, mis. cara menyambung Wi-Fi atau reset password.</>}</Empty>
                ) : null}
                {rows.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <a className="fw-semibold text-reset" href={'/admin/kb/' + a.id}>{a.title}</a>
                      <span className="d-block small text-secondary">{num(a.chars)} karakter{a.author ? ' · ' + a.author : ''}</span>
                    </td>
                    <td className="d-none d-md-table-cell small">{a.icon ? <i className={a.icon + ' me-1 text-secondary'} aria-hidden="true" /> : null}{a.category ?? 'Umum'}</td>
                    <td>{a.published ? <span className="badge text-bg-success">Terbit</span> : <span className="badge text-bg-secondary">Draf</span>}</td>
                    <td className="d-none d-lg-table-cell small text-nowrap">{fmtDateTime(a.updated_at)}</td>
                    <td className="text-end text-nowrap">
                      <a className="btn btn-light btn-sm me-1" href={'/admin/kb/' + a.id} aria-label={'Ubah ' + a.title}><i className="ri-pencil-line" /></a>
                      <form className="d-inline" method="post" action={'/do/admin/kb' + qs(query)}>
                        <Csrf session={session} />
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="action" value="toggle" />
                        <button className={'btn btn-sm ' + (a.published ? 'btn-outline-secondary' : 'btn-outline-success')} type="submit"
                          title={a.published ? 'Sembunyikan dari halaman publik' : 'Terbitkan di halaman publik'} aria-label={(a.published ? 'Sembunyikan ' : 'Terbitkan ') + a.title}>
                          <i className={a.published ? 'ri-eye-off-line' : 'ri-send-plane-line'} />
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager total={total} page={page} query={query} />
        </div>
      </div>
    </AdminPage>
  );
}
