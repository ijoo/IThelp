// Editor artikel Basis Pengetahuan (dipakai /admin/kb/new dan /admin/kb/<id>). Isi berupa teks biasa: baris baru
// dipertahankan di halaman publik. Bila simpan ditolak server, isi dipulihkan dari sessionStorage (forms.js).
import type { Session } from '@/lib/auth';
import { KB_LIMITS } from '@/lib/kb-admin';
import { AdminPage, Csrf, DeleteForm } from '@/components/ui';

type Article = { id: number; title: string; body: string; category_id: number | null; published: boolean; author: string; created_at: string; updated_at: string };

export function KbEditor({ session, article, categories, keep, error }: {
  session: Session; article: Article | null; categories: { id: number; name: string; active: boolean }[];
  keep: Record<string, string> | null; error: string | null;
}) {
  const a = article;
  const val = (k: 'title' | 'category_id', cur: string) => (keep && k in keep ? keep[k] : cur);
  const published = keep ? keep.published === '1' : a?.published ?? false;
  const draftKey = 'kb-draft-' + (a?.id ?? 'new');
  const cats = categories.filter((c) => c.active || c.id === a?.category_id);
  return (
    <AdminPage title={a ? 'Ubah Artikel' : 'Tulis Artikel'} active="/admin/kb" session={session}>
      <nav className="mb-2 small" aria-label="Navigasi"><a href="/admin/kb" className="text-decoration-none"><i className="ri-arrow-left-line me-1" aria-hidden="true" />Basis Pengetahuan</a></nav>
      <div className="row g-3">
        <div className="col-xl-8">
          <form className="card" method="post" action="/do/admin/kb" data-kb-editor={draftKey} data-kb-restore={error ? '1' : undefined}>
            <Csrf session={session} />
            <input type="hidden" name="id" value={a?.id ?? ''} />
            <input type="hidden" name="action" value="save" />
            <div className="card-body">
              {error ? <div className="alert alert-danger py-2" role="alert">{error}</div> : null}
              <div className="mb-3">
                <label className="form-label" htmlFor="kb-title">Judul <span className="text-danger" aria-hidden="true">*</span></label>
                <input className="form-control form-control-lg" id="kb-title" name="title" maxLength={KB_LIMITS.title} required defaultValue={val('title', a?.title ?? '')}
                  placeholder="Mis. Cara menyambung ke Wi-Fi sekolah" />
              </div>
              <div className="mb-3" style={{ maxWidth: '22rem' }}>
                <label className="form-label" htmlFor="kb-cat">Kategori</label>
                <select className="form-select" id="kb-cat" name="category_id" defaultValue={val('category_id', String(a?.category_id ?? ''))}>
                  <option value="">Umum (tanpa kategori)</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.name}{c.active ? '' : ' (nonaktif)'}</option>)}
                </select>
              </div>
              <div className="mb-2">
                <label className="form-label d-flex" htmlFor="kb-body">Isi artikel <span className="ms-auto small text-secondary" data-kb-count="">0 / {KB_LIMITS.body.toLocaleString('id-ID')}</span></label>
                <textarea className="form-control ip-kb-body" id="kb-body" name="body" rows={18} maxLength={KB_LIMITS.body} defaultValue={a?.body ?? ''}
                  placeholder={'Tulis langkah demi langkah, mis.:\n1. Buka Pengaturan > Wi-Fi.\n2. Pilih jaringan IPEKA-Staff.\n3. Masuk dengan email sekolah.'} />
              </div>
            </div>
            <div className="card-footer d-flex flex-wrap align-items-center gap-3">
              <div className="form-check form-switch mb-0">
                <input className="form-check-input" type="checkbox" role="switch" id="kb-published" name="published" value="1" defaultChecked={published} />
                <label className="form-check-label" htmlFor="kb-published">Terbitkan di halaman publik</label>
              </div>
              <button className="btn btn-primary ms-auto" type="submit"><i className="ri-save-line me-1" aria-hidden="true" />Simpan</button>
            </div>
          </form>
        </div>
        <aside className="col-xl-4 d-grid gap-3 align-content-start">
          {a ? (
            <section className="card">
              <div className="card-header fw-semibold"><i className="ri-information-line me-1" aria-hidden="true" />Artikel</div>
              <div className="card-body small">
                <p className="mb-2">{a.published ? <span className="badge text-bg-success">Terbit</span> : <span className="badge text-bg-secondary">Draf</span>}</p>
                <dl className="ip-tk-facts mb-3">
                  <dt>Dibuat</dt><dd>{a.created_at}</dd>
                  <dt>Diperbarui</dt><dd>{a.updated_at}{a.author ? ' oleh ' + a.author : ''}</dd>
                </dl>
                <div className="d-flex flex-wrap gap-2">
                  {a.published ? <a className="btn btn-light btn-sm" href={'/kb/' + a.id} target="_blank" rel="noopener"><i className="ri-external-link-line me-1" aria-hidden="true" />Lihat di halaman publik</a> : null}
                  <DeleteForm action="/do/admin/kb" session={session} id={a.id} confirm={'Hapus artikel "' + a.title + '"? Tidak bisa dibatalkan.'} label="Hapus artikel" />
                </div>
              </div>
            </section>
          ) : null}
          <section className="card">
            <div className="card-header fw-semibold"><i className="ri-lightbulb-line me-1" aria-hidden="true" />Tips menulis</div>
            <div className="card-body small">
              <ul className="mb-0 ps-3 d-grid gap-1">
                <li>Isi tampil sebagai teks biasa; baris baru dan baris kosong dipertahankan.</li>
                <li>Pakai judul yang sama dengan kata yang dicari guru/staf, mis. &quot;Printer tidak mau mencetak&quot;.</li>
                <li>Tulis langkah bernomor yang pendek, dan sebutkan kapan sebaiknya membuat tiket.</li>
                <li>Simpan sebagai draf selama belum selesai; draf tidak tampil di halaman publik.</li>
              </ul>
            </div>
          </section>
        </aside>
      </div>
    </AdminPage>
  );
}
