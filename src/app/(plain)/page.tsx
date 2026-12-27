// Halaman depan publik: lapor masalah IT (Buat Tiket) atau cari solusi di Basis Pengetahuan. Tanpa login.
import { redirect } from 'next/navigation';
import { getSession, googleReady, readFlash } from '@/lib/auth';
import { identity, setupDone } from '@/lib/settings';
import { formOptions, kbList } from '@/lib/helpdesk';
import { PublicShell } from '@/components/public';

export const metadata = { title: 'IT Helpdesk' };

export default async function Home() {
  if (!(await setupDone())) redirect('/setup');
  const [id, session, flash, google, opts, articles] = await Promise.all([
    identity(), getSession(), readFlash(), googleReady(), formOptions(), kbList('', 0, 6),
  ]);
  return (
    <PublicShell id={id} session={session} active="/" flash={flash}>
      <section className="ip-pub-hero">
        <div className="ip-pub-wrap ip-pub-hero-grid">
          <div className="ip-pub-hero-main">
            <p className="ip-pub-eyebrow"><i className="ri-customer-service-2-line" aria-hidden="true" />Layanan Tim IT {id.school}</p>
            <h1 className="ip-pub-title">Ada kendala IT? Laporkan, Tim IT tindak lanjuti.</h1>
            <p className="ip-pub-lead">
              Laptop, Chromebook, proyektor, printer, WiFi, aplikasi, atau akun sekolah bermasalah? Kirim tiket, lalu pantau
              statusnya sampai selesai.
            </p>
            <form className="ip-pub-search ip-pub-search-hero" action="/kb" role="search">
              <label htmlFor="pub-q" className="ip-pub-search-label">Cari solusi dulu</label>
              <div className="ip-pub-search-box">
                <i className="ri-search-line" aria-hidden="true" />
                <input id="pub-q" name="q" type="search" placeholder="Mis. lupa password, WiFi, printer" maxLength={80} />
                <button className="btn btn-primary" type="submit">Cari</button>
              </div>
              <p className="ip-pub-search-hint">Banyak masalah umum sudah ada panduannya di Basis Pengetahuan.</p>
            </form>
          </div>
          <aside className="ip-pub-hero-card" aria-labelledby="hero-card-title">
            <h2 id="hero-card-title" className="ip-pub-hero-card-title">Cara kerjanya</h2>
            <ol className="ip-pub-steps">
              <li><span className="ip-pub-step-n">1</span><div><strong>Kirim tiket</strong><p>Tulis masalahnya, kategori, dan lokasi. Anda mendapat nomor tiket dan tautan untuk memantau statusnya.</p></div></li>
              <li><span className="ip-pub-step-n">2</span><div><strong>Tim IT menangani</strong><p>Petugas menerima tiket, menghubungi Anda bila perlu, lalu mengerjakannya.</p></div></li>
              <li><span className="ip-pub-step-n">3</span><div><strong>Selesai</strong><p>Pantau status lewat tautan tiket. Tiket ditutup setelah masalah teratasi.</p></div></li>
            </ol>
            <a className="btn ip-pub-cta" href="/lapor"><i className="ri-add-circle-line" aria-hidden="true" />Buat Tiket</a>
            <p className="ip-pub-hero-note">
              {google ? <><i className="ri-shield-user-line" aria-hidden="true" />Masuk dengan akun Google sekolah saat mengirim.</>
                : <><i className="ri-user-line" aria-hidden="true" />Cukup isi nama Anda, tanpa perlu login.</>}
            </p>
          </aside>
        </div>
      </section>

      <section className="ip-pub-section">
        <div className="ip-pub-wrap">
          <h2 className="ip-pub-h2">Pilih jenis masalah</h2>
          <ul className="ip-pub-cats">
            {opts.categories.map((c) => (
              <li key={c.id}>
                <a href={'/lapor?kategori=' + c.id}>
                  <i className={c.icon} aria-hidden="true" />
                  <span>{c.name}</span>
                  <i className="ri-arrow-right-line ip-pub-cats-go" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="ip-pub-section">
        <div className="ip-pub-wrap">
          <div className="ip-pub-section-head">
            <h2 className="ip-pub-h2">Basis Pengetahuan</h2>
            <a className="ip-pub-more" href="/kb">Semua artikel<i className="ri-arrow-right-line" aria-hidden="true" /></a>
          </div>
          {articles.length ? (
            <ul className="ip-pub-kb-grid">
              {articles.map((a) => (
                <li key={a.id}>
                  <a className="ip-pub-kb-card" href={'/kb/' + a.id}>
                    <span className="ip-pub-kb-cat"><i className={a.icon ?? 'ri-article-line'} aria-hidden="true" />{a.category ?? 'Umum'}</span>
                    <strong>{a.title}</strong>
                    <span className="ip-pub-kb-excerpt">{a.excerpt}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <div className="ip-pub-empty">
              <i className="ri-book-open-line" aria-hidden="true" />
              <strong>Belum ada artikel.</strong>
              <span>Tim IT sedang menyiapkan panduan untuk masalah yang sering terjadi. Sementara itu, langsung <a href="/lapor">buat tiket</a>.</span>
            </div>
          )}
        </div>
      </section>
    </PublicShell>
  );
}
