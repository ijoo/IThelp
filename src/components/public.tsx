// Kerangka halaman publik (/, /lapor, /kb, /tiket): header dengan merek sekolah, navigasi, dan footer.
// Gaya di public/assets/css/public.css (kelas .ip-pub-*).
import { asset } from '@/lib/page';
import type { Identity } from '@/lib/settings';
import type { Session } from '@/lib/auth';

export function PublicShell({ id, session, active, flash, narrow = false, children }: {
  id: Identity; session: Session | null; active: '/' | '/lapor' | '/kb' | ''; flash?: [string, string] | null; narrow?: boolean; children: React.ReactNode;
}) {
  const nav: [href: '/' | '/kb', label: string, icon: string][] = [['/', 'Beranda', 'ri-home-5-line'], ['/kb', 'Basis Pengetahuan', 'ri-book-open-line']];
  const year = new Date().getFullYear();
  return (
    <div className="ip-pub">
      <header className="ip-pub-header">
        <div className="ip-pub-wrap ip-pub-bar">
          <a className="ip-pub-brand" href="/">
            <img className="ip-pub-logo ip-pub-logo-light" src={asset('images/logo-color.png')} alt="" />
            <img className="ip-pub-logo ip-pub-logo-dark" src={asset('images/logo-white.png')} alt="" />
            <span className="ip-pub-brand-text">
              <span className="ip-pub-app">{id.appName}</span>
              <span className="ip-pub-school">{id.school}</span>
            </span>
          </a>
          <nav className="ip-pub-nav" aria-label="Menu utama">
            {nav.map(([href, label, icon]) => (
              <a key={href} href={href} className={active === href ? 'is-active' : ''} aria-current={active === href ? 'page' : undefined}>
                <i className={icon} aria-hidden="true" /><span>{label}</span>
              </a>
            ))}
          </nav>
          <div className="ip-pub-actions">
            {session ? (
              <a className="btn btn-light ip-pub-btn" href="/admin"><i className="ri-dashboard-line" aria-hidden="true" /><span>{session.role === 'requester' ? 'Tiket Saya' : 'Dashboard'}</span></a>
            ) : (
              <a className="btn btn-light ip-pub-btn" href="/admin/login"><i className="ri-login-box-line" aria-hidden="true" /><span>Masuk</span></a>
            )}
            <a className={'btn btn-primary ip-pub-btn' + (active === '/lapor' ? ' active' : '')} href="/lapor"><i className="ri-add-circle-line" aria-hidden="true" /><span>Buat Tiket</span></a>
          </div>
        </div>
      </header>
      <main className="ip-pub-main">
        {flash ? (
          <div className={'ip-pub-wrap' + (narrow ? ' ip-pub-narrow-flash' : '')}>
            <div className={'alert alert-' + flash[1] + ' ip-pub-flash'} role={flash[1] === 'danger' ? 'alert' : 'status'}>
              <i className={(flash[1] === 'success' ? 'ri-checkbox-circle-line' : flash[1] === 'danger' ? 'ri-error-warning-line' : 'ri-information-line')} aria-hidden="true" />
              <span>{flash[0]}</span>
            </div>
          </div>
        ) : null}
        {children}
      </main>
      <footer className="ip-pub-footer">
        <div className="ip-pub-wrap">
          <span>&copy; {year} {id.school}{id.location && !id.school.includes(id.location) ? ' · ' + id.location : ''}</span>
          <span>{id.appName}</span>
        </div>
      </footer>
    </div>
  );
}

export function GoogleMark() {
  return (
    <svg className="ip-pub-gmark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
