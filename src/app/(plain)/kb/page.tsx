// Basis Pengetahuan publik: artikel yang sudah terbit, dengan pencarian dan filter kategori. Tanpa login.
import { redirect } from 'next/navigation';
import { getSession, readFlash } from '@/lib/auth';
import { identity, setupDone } from '@/lib/settings';
import { formOptions, kbList } from '@/lib/helpdesk';
import { readParams, qs, type SearchParams } from '@/lib/page';
import { clean, int } from '@/lib/util';
import { PublicShell } from '@/components/public';

export const metadata = { title: 'Basis Pengetahuan | IT Helpdesk' };

export default async function KbPage({ searchParams }: { searchParams: SearchParams }) {
  if (!(await setupDone())) redirect('/setup');
  const p = await readParams(searchParams);
  const q = clean(p.q, 80);
  const cat = int(p.kategori);
  const [id, session, flash, opts, articles] = await Promise.all([identity(), getSession(), readFlash(), formOptions(), kbList(q, cat, 100)]);
  const filtered = q !== '' || cat > 0;
  return (
    <PublicShell id={id} session={session} active="/kb" flash={flash}>
      <div className="ip-pub-wrap ip-pub-page">
        <header className="ip-pub-page-head">
          <h1 className="ip-pub-h1">Basis Pengetahuan</h1>
          <p className="ip-pub-muted">Panduan dan solusi untuk masalah IT yang sering terjadi.</p>
        </header>
        <form className="ip-pub-search ip-pub-search-inline" action="/kb" role="search">
          <label htmlFor="kb-q" className="visually-hidden">Cari artikel</label>
          <div className="ip-pub-search-box">
            <i className="ri-search-line" aria-hidden="true" />
            <input id="kb-q" name="q" type="search" placeholder="Cari artikel" maxLength={80} defaultValue={q} />
            {cat ? <input type="hidden" name="kategori" value={cat} /> : null}
            <button className="btn btn-primary" type="submit">Cari</button>
          </div>
        </form>
        <nav className="ip-pub-chips" aria-label="Kategori">
          <a href={'/kb' + qs({ q })} className={cat ? '' : 'is-active'}>Semua</a>
          {opts.categories.map((c) => (
            <a key={c.id} href={'/kb' + qs({ q, kategori: c.id })} className={cat === c.id ? 'is-active' : ''}><i className={c.icon} aria-hidden="true" />{c.name}</a>
          ))}
        </nav>
        {articles.length ? (
          <ul className="ip-pub-kb-list">
            {articles.map((a) => (
              <li key={a.id}>
                <a href={'/kb/' + a.id}>
                  <span className="ip-pub-kb-cat"><i className={a.icon ?? 'ri-article-line'} aria-hidden="true" />{a.category ?? 'Umum'} · {a.updated_at}</span>
                  <strong>{a.title}</strong>
                  <span className="ip-pub-kb-excerpt">{a.excerpt}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <div className="ip-pub-empty">
            <i className={filtered ? 'ri-search-eye-line' : 'ri-book-open-line'} aria-hidden="true" />
            <strong>{filtered ? 'Tidak ada artikel yang cocok.' : 'Belum ada artikel.'}</strong>
            <span>{filtered ? <>Coba kata lain, atau <a href="/lapor">buat tiket</a> supaya Tim IT membantu langsung.</> : <>Tim IT sedang menyiapkan panduan. Sementara itu, langsung <a href="/lapor">buat tiket</a>.</>}</span>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
