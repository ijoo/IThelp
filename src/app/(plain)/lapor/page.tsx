// Formulir tiket publik. Login Google sudah diatur: wajib masuk dulu (nama & email dari akun Google).
// Belum diatur: pelapor mengisi namanya sendiri. Kiriman diproses /lapor/kirim.
import { redirect } from 'next/navigation';
import { readFlash, readReopen } from '@/lib/auth';
import { identity, setupDone } from '@/lib/settings';
import { TICKET_LIMITS, formOptions, kbList } from '@/lib/helpdesk';
import { formToken, reportMode } from '@/lib/public';
import { readParams, type SearchParams } from '@/lib/page';
import { int } from '@/lib/util';
import { mailReady } from '@/lib/mail';
import { GoogleMark, PublicShell } from '@/components/public';

export const metadata = { title: 'Buat Tiket | IT Helpdesk' };

type Keep = Partial<Record<'subject' | 'description' | 'category_id' | 'level_id' | 'location' | 'requester_name' | 'requester_email' | 'requester_contact', string>>;

export default async function ReportPage({ searchParams }: { searchParams: SearchParams }) {
  if (!(await setupDone())) redirect('/setup');
  const p = await readParams(searchParams);
  const [id, { mode, session, reporter }, flash, reopen, opts, articles, mailOn] = await Promise.all([
    identity(), reportMode(), readFlash(), readReopen<{ modal: string; data: Keep; error: string | null }>(), formOptions(), kbList('', 0, 4), mailReady(),
  ]);
  const keep: Keep = reopen?.modal === 'lapor' ? reopen.data ?? {} : {};
  const category = keep.category_id ?? (int(p.kategori) ? String(int(p.kategori)) : '');
  const needLogin = mode === 'google' && !reporter;
  // Pesan galat formulir tampil di dalam kartu; flash lain (mis. sukses login) di atas.
  const formError = reopen?.modal === 'lapor' ? reopen.error : null;
  const topFlash = flash && !(formError && flash[0] === formError) ? flash : null;

  return (
    <PublicShell id={id} session={session} active="/lapor" flash={topFlash}>
      <div className="ip-pub-wrap ip-pub-page">
        <header className="ip-pub-page-head">
          <h1 className="ip-pub-h1">Buat Tiket</h1>
          <p className="ip-pub-muted">Sampaikan masalah IT Anda. Tim IT akan menindaklanjuti dan Anda bisa memantau statusnya.</p>
        </header>
        <div className="ip-pub-form-grid">
          <section className="ip-pub-card" aria-labelledby="form-title">
            <h2 id="form-title" className="visually-hidden">Formulir tiket</h2>
            {needLogin ? (
              <div className="ip-pub-gate">
                <span className="ip-pub-gate-icon" aria-hidden="true"><i className="ri-shield-user-line" /></span>
                <h3>Masuk dulu dengan akun Google sekolah</h3>
                <p className="ip-pub-muted">
                  Supaya Tim IT tahu siapa pelapornya dan bisa menghubungi Anda, tiket dikirim memakai akun Google sekolah. Setelah masuk, Anda kembali ke formulir ini.
                </p>
                <a className="btn ip-pub-google btn-lg" href="/auth/login?next=/lapor"><GoogleMark />Masuk dengan Google</a>
                {session && !reporter ? (
                  <p className="small ip-pub-muted mt-3 mb-0">Anda sedang masuk dengan PIN superadmin. Tiket dikirim memakai akun Google, jadi masuk dengan Google untuk mencobanya.</p>
                ) : null}
              </div>
            ) : (
              <>
              {reporter && session ? (
                <form className="ip-pub-reporter mb-4" method="post" action="/auth/logout">
                  <input type="hidden" name="csrf" value={session.csrf} />
                  <span className="ip-pub-avatar" aria-hidden="true">{reporter.name.slice(0, 1).toUpperCase()}</span>
                  <span><strong>{reporter.name}</strong><span className="ip-pub-muted d-block small">{reporter.email}{mailOn ? ' · nomor tiket dikirim ke email ini' : ''}</span></span>
                  <button className="btn btn-link btn-sm ms-auto p-0" type="submit">Bukan Anda? Keluar</button>
                </form>
              ) : null}
              <form method="post" action="/lapor/kirim" className="ip-pub-form" data-draft="lapor" data-draft-restore={reopen?.modal === 'lapor' ? '' : undefined}>
                <input type="hidden" name="form_token" value={formToken()} />
                {session ? <input type="hidden" name="csrf" value={session.csrf} /> : null}
                <div className="ip-pub-hp" aria-hidden="true">
                  <label htmlFor="website">Jangan diisi</label>
                  <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
                </div>
                {formError ? <div className="alert alert-danger" role="alert"><i className="ri-error-warning-line me-2" aria-hidden="true" />{formError}</div> : null}

                {reporter ? null : (
                  <fieldset className="ip-pub-fieldset">
                    <legend>Pelapor</legend>
                    <div className="row g-3">
                      <div className="col-12">
                        <label className="form-label" htmlFor="requester_name">Nama pelapor <span className="text-danger" aria-hidden="true">*</span></label>
                        <input className="form-control" id="requester_name" name="requester_name" maxLength={TICKET_LIMITS.name} required autoComplete="name" defaultValue={keep.requester_name ?? ''} />
                      </div>
                      <div className="col-sm-7">
                        <label className="form-label" htmlFor="requester_email">Email <span className="ip-pub-muted">(opsional)</span></label>
                        <input className="form-control" id="requester_email" name="requester_email" type="email" maxLength={TICKET_LIMITS.email} autoComplete="email" inputMode="email" defaultValue={keep.requester_email ?? ''} aria-describedby="email-help" />
                        <div className="form-text" id="email-help">{mailOn ? 'Nomor tiket dan tautan status dikirim ke email ini.' : 'Supaya Tim IT bisa menghubungi Anda.'}</div>
                      </div>
                      <div className="col-sm-5">
                        <label className="form-label" htmlFor="requester_contact">No. HP / WA <span className="ip-pub-muted">(opsional)</span></label>
                        <input className="form-control" id="requester_contact" name="requester_contact" type="tel" maxLength={TICKET_LIMITS.contact} autoComplete="tel" inputMode="tel" defaultValue={keep.requester_contact ?? ''} />
                      </div>
                    </div>
                  </fieldset>
                )}

                <fieldset className="ip-pub-fieldset">
                  <legend>Masalah</legend>
                  <div className="mb-3">
                    <label className="form-label" htmlFor="subject">Judul singkat <span className="text-danger" aria-hidden="true">*</span></label>
                    <input className="form-control" id="subject" name="subject" maxLength={TICKET_LIMITS.subject} required placeholder="Mis. Proyektor kelas 7A tidak menyala" defaultValue={keep.subject ?? ''} />
                  </div>
                  <div className="mb-3">
                    <span className="form-label d-block" id="cat-label">Kategori <span className="text-danger" aria-hidden="true">*</span></span>
                    <div className="ip-pub-choice" role="radiogroup" aria-labelledby="cat-label">
                      {opts.categories.map((c, i) => (
                        <label key={c.id} className="ip-pub-choice-item">
                          <input type="radio" name="category_id" value={c.id} required={i === 0} defaultChecked={category === String(c.id)} />
                          <span><i className={c.icon} aria-hidden="true" />{c.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="row g-3 mb-3">
                    <div className="col-sm-7">
                      <label className="form-label" htmlFor="location">Lokasi / ruangan</label>
                      <input className="form-control" id="location" name="location" maxLength={TICKET_LIMITS.location} list="location-list" placeholder="Mis. Kelas 7A, Lab Komputer, Ruang Guru" defaultValue={keep.location ?? ''} />
                      <datalist id="location-list">{opts.locations.map((l) => <option key={l.name} value={l.name}>{l.building}</option>)}</datalist>
                    </div>
                    <div className="col-sm-5">
                      <label className="form-label" htmlFor="level_id">Jenjang</label>
                      <select className="form-select" id="level_id" name="level_id" defaultValue={keep.level_id ?? ''}>
                        <option value="">Pilih (opsional)</option>
                        {opts.levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="description">Uraian masalah <span className="text-danger" aria-hidden="true">*</span></label>
                    <textarea className="form-control" id="description" name="description" rows={6} minLength={10} maxLength={TICKET_LIMITS.description} required
                      placeholder={'Apa yang terjadi, sejak kapan, dan apa yang sudah dicoba.\nSebutkan juga nama/nomor perangkat bila ada.'} defaultValue={keep.description ?? ''} />
                  </div>
                </fieldset>

                <div className="ip-pub-submit">
                  <button className="btn btn-primary btn-lg" type="submit"><i className="ri-send-plane-line me-2" aria-hidden="true" />Kirim tiket</button>
                  <span className="ip-pub-muted small">Setelah terkirim, Anda mendapat nomor tiket dan tautan untuk memantau statusnya{mailOn ? ', juga lewat email' : ''}.</span>
                </div>
              </form>
              </>
            )}
          </section>

          <aside className="ip-pub-aside">
            <section className="ip-pub-card ip-pub-tip">
              <h2 className="ip-pub-h3"><i className="ri-lightbulb-line" aria-hidden="true" />Supaya cepat ditangani</h2>
              <ul>
                <li>Satu tiket untuk satu masalah.</li>
                <li>Sebutkan lokasi dan nama/nomor perangkat.</li>
                <li>Tulis pesan error persis seperti yang muncul.</li>
                <li>Darurat (mis. ujian berjalan)? Hubungi Tim IT langsung juga.</li>
              </ul>
            </section>
            <section className="ip-pub-card">
              <h2 className="ip-pub-h3"><i className="ri-book-open-line" aria-hidden="true" />Mungkin sudah ada solusinya</h2>
              {articles.length ? (
                <ul className="ip-pub-links">
                  {articles.map((a) => <li key={a.id}><a href={'/kb/' + a.id}>{a.title}</a></li>)}
                </ul>
              ) : <p className="ip-pub-muted small mb-2">Belum ada artikel di Basis Pengetahuan.</p>}
              <a className="ip-pub-more" href="/kb">Buka Basis Pengetahuan<i className="ri-arrow-right-line" aria-hidden="true" /></a>
            </section>
          </aside>
        </div>
      </div>
    </PublicShell>
  );
}
