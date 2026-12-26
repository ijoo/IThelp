// Detail Tiket Saya: percakapan dengan Tim IT (tanpa catatan internal), balas, buka lagi, konfirmasi selesai + nilai.
// Hanya tiket milik akun yang login (myTicket memfilter requester_id). Form ke handler '/admin/my-tickets'.
import { notFound, redirect } from 'next/navigation';
import { getSession, readReopen, requireStaff, type Session } from '@/lib/auth';
import { TICKET_STATUS } from '@/lib/config';
import { RATING_LABEL, myTicket, type MyTicket } from '@/lib/my-tickets';
import { NOTE_MAX } from '@/lib/tickets';
import { fmtDateTime, int } from '@/lib/util';
import { AdminPage, Csrf, TicketBadge } from '@/components/ui';

type Keep = Record<string, string> | null;

function Hidden({ session, t, action }: { session: Session; t: MyTicket; action: string }) {
  return (
    <>
      <Csrf session={session} />
      <input type="hidden" name="id" value={t.id} />
      <input type="hidden" name="version" value={t.version} />
      <input type="hidden" name="action" value={action} />
    </>
  );
}

/** Pilihan bintang 1-5 (radio; tampil terbalik supaya bintang sebelum yang dipilih ikut menyala). */
function Stars({ id, value }: { id: string; value: string }) {
  return (
    <fieldset className="mb-2">
      <legend className="form-label fs-6 mb-1">Penilaian layanan <span className="text-danger" aria-hidden="true">*</span></legend>
      <div className="ip-stars">
        {[5, 4, 3, 2, 1].map((n) => (
          <span key={n}>
            <input className="visually-hidden" type="radio" name="rating" value={n} id={id + n} required defaultChecked={value === String(n)} />
            <label htmlFor={id + n} title={RATING_LABEL[n]}><i className="ri-star-fill" aria-hidden="true" /><span className="visually-hidden">{n} bintang: {RATING_LABEL[n]}</span></label>
          </span>
        ))}
        <span className="ip-stars-hint small text-secondary" data-stars-hint="">Pilih 1–5 bintang</span>
      </div>
    </fieldset>
  );
}

function Rated({ t }: { t: MyTicket }) {
  return (
    <section className="card">
      <div className="card-body d-flex flex-wrap align-items-center gap-3">
        <i className="ri-checkbox-circle-line fs-2 text-success" aria-hidden="true" />
        <div className="me-auto">
          <strong className="d-block">Tiket ditutup{t.closed_at ? ' ' + fmtDateTime(t.closed_at) : ''}.</strong>
          <span className="text-secondary small">Masalah muncul lagi? Buat tiket baru dan sebutkan nomor {t.code}.</span>
        </div>
        {t.rating ? (
          <div className="text-end">
            <span className="ip-stars-static" aria-label={'Nilai Anda ' + t.rating + ' dari 5'}>{'★'.repeat(t.rating)}<span>{'★'.repeat(5 - t.rating)}</span></span>
            <span className="d-block small text-secondary">{RATING_LABEL[t.rating]}{t.rating_note ? ': “' + t.rating_note + '”' : ''}</span>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Actions({ session, t, keep, lastTeam }: { session: Session; t: MyTicket; keep: Keep; lastTeam: string | null }) {
  const k = (action: string, field: string) => (keep && keep.action === action ? keep[field] ?? '' : '');
  // Isi textarea utuh dipulihkan dari sessionStorage bila kiriman ditolak (cookie pengisi ulang dipotong).
  const draft = (action: string) => ({ 'data-draft': 'my-' + action + '-' + t.id, 'data-draft-restore': keep && keep.action === action ? '' : undefined });
  const reply = (
    <form className="card" method="post" action="/do/admin/my-tickets" id="balas" {...draft('reply')}>
      <Hidden session={session} t={t} action="reply" />
      <div className="card-header fw-semibold"><i className="ri-reply-line me-1" aria-hidden="true" />{t.status === 'waiting' ? 'Jawab Tim IT' : 'Kirim pesan ke Tim IT'}</div>
      <div className="card-body">
        <label className="visually-hidden" htmlFor="my-body">Pesan</label>
        <textarea className="form-control" id="my-body" name="body" rows={4} maxLength={NOTE_MAX} required defaultValue={k('reply', 'body')}
          placeholder={t.status === 'waiting' ? 'Tulis jawaban atau konfirmasi yang diminta Tim IT' : 'Mis. informasi tambahan, waktu Anda bisa ditemui, atau pertanyaan'} />
        <div className="form-text">{t.status === 'waiting' ? 'Setelah dikirim, tiket kembali ditangani Tim IT.' : 'Petugas akan menerima pesan Anda.'}</div>
      </div>
      <div className="card-footer text-end"><button className="btn btn-primary" type="submit"><i className="ri-send-plane-line me-1" aria-hidden="true" />Kirim</button></div>
    </form>
  );
  if (t.status === 'waiting') {
    return (
      <>
        <div className="alert alert-warning mb-0" role="status">
          <strong className="d-block mb-1"><i className="ri-chat-history-line me-1" aria-hidden="true" />Tim IT menunggu jawaban Anda</strong>
          {lastTeam ? <div className="ip-tk-body">{lastTeam}</div> : 'Tim IT membutuhkan informasi atau konfirmasi agar tiket bisa dilanjutkan.'}
        </div>
        {reply}
      </>
    );
  }
  if (t.status === 'new' || t.status === 'in_progress') return reply;
  if (t.status === 'resolved') {
    return (
      <section className="card ip-my-confirm" id="konfirmasi">
        <div className="card-header fw-semibold"><i className="ri-question-answer-line me-1" aria-hidden="true" />Apakah masalahnya sudah beres?</div>
        <div className="card-body">
          <p className="text-secondary small">Tim IT menandai tiket ini selesai{t.resolved_at ? ' pada ' + fmtDateTime(t.resolved_at) : ''}. Konfirmasi agar tiket ditutup, atau beri tahu bila masih bermasalah.</p>
          <div className="row g-3">
            <form className="col-md-7" method="post" action="/do/admin/my-tickets" data-stars-form="" {...draft('confirm')}>
              <Hidden session={session} t={t} action="confirm" />
              <div className="ip-my-choice is-ok h-100">
                <h3 className="h6"><i className="ri-thumb-up-line me-1" aria-hidden="true" />Ya, sudah beres</h3>
                <Stars id="rate-c" value={k('confirm', 'rating')} />
                <label className="form-label small" htmlFor="rate-note">Komentar (opsional)</label>
                <input className="form-control mb-2" id="rate-note" name="rating_note" maxLength={500} defaultValue={k('confirm', 'rating_note')} placeholder="Mis. cepat dan ramah, terima kasih" />
                <button className="btn btn-success" type="submit"><i className="ri-check-double-line me-1" aria-hidden="true" />Konfirmasi &amp; tutup tiket</button>
              </div>
            </form>
            <form className="col-md-5" method="post" action="/do/admin/my-tickets" {...draft('reopen')}>
              <Hidden session={session} t={t} action="reopen" />
              <div className="ip-my-choice h-100">
                <h3 className="h6"><i className="ri-error-warning-line me-1" aria-hidden="true" />Masih bermasalah</h3>
                <label className="visually-hidden" htmlFor="reopen-body">Apa yang masih bermasalah</label>
                <textarea className="form-control mb-2" id="reopen-body" name="body" rows={4} minLength={5} maxLength={NOTE_MAX} required defaultValue={k('reopen', 'body')} placeholder="Jelaskan apa yang masih terjadi" />
                <button className="btn btn-outline-danger" type="submit"><i className="ri-restart-line me-1" aria-hidden="true" />Buka lagi tiket</button>
              </div>
            </form>
          </div>
        </div>
      </section>
    );
  }
  // closed
  if (t.rating) return <Rated t={t} />;
  return (
    <>
      <Rated t={t} />
      <form className="card" method="post" action="/do/admin/my-tickets" data-stars-form="" id="nilai" {...draft('rate')}>
        <Hidden session={session} t={t} action="rate" />
        <div className="card-header fw-semibold"><i className="ri-star-smile-line me-1" aria-hidden="true" />Beri penilaian layanan</div>
        <div className="card-body">
          <Stars id="rate-r" value={k('rate', 'rating')} />
          <label className="form-label small" htmlFor="rate-note2">Komentar (opsional)</label>
          <input className="form-control" id="rate-note2" name="rating_note" maxLength={500} defaultValue={k('rate', 'rating_note')} />
        </div>
        <div className="card-footer text-end"><button className="btn btn-primary" type="submit">Kirim penilaian</button></div>
      </form>
    </>
  );
}

export default async function MyTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const id = int((await params).id);
  // Tim IT/superadmin yang membuka tautan pelapor (mis. dari email) langsung ke detail tiket staf.
  const s = await getSession();
  if (s && s.role !== 'requester' && id) redirect('/admin/tickets/' + id);
  const session = await requireStaff('/admin/my-tickets', id ? '/admin/my-tickets/' + id : undefined);
  const d = await myTicket(session.email!, id);
  if (!d) notFound();
  const { t, timeline } = d;
  const reopen = await readReopen<{ modal: string; data: Record<string, string>; error: string | null }>();
  const keep = reopen?.modal === 'my-ticket' && int(reopen.data?.id) === t.id ? reopen.data : null;
  const lastTeam = [...timeline].reverse().find((h) => h.type === 'comment' && !h.mine)?.body ?? null;
  return (
    <AdminPage title={'Tiket ' + t.code} active="/admin/my-tickets" session={session}>
      <nav className="mb-2 small" aria-label="Navigasi"><a href="/admin/my-tickets" className="text-decoration-none"><i className="ri-arrow-left-line me-1" aria-hidden="true" />Tiket Saya</a></nav>
      <div className="row g-3">
        <div className="col-xl-8 d-grid gap-3 align-content-start">
          <article className="card">
            <div className="card-body">
              <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                <span className="text-secondary fw-semibold">{t.code}</span>
                <TicketBadge status={t.status} />
              </div>
              <h2 className="h4 mb-3">{t.subject}</h2>
              <div className="ip-tk-body">{t.description || <span className="text-secondary">Tanpa uraian.</span>}</div>
            </div>
          </article>
          <Actions session={session} t={t} keep={keep} lastTeam={lastTeam} />
          <section className="card" aria-labelledby="my-history">
            <div className="card-header fw-semibold" id="my-history"><i className="ri-history-line me-1" aria-hidden="true" />Perkembangan</div>
            <div className="card-body">
              <ol className="ip-tk-timeline">
                <li className="ip-tk-event">
                  <span className="ip-tk-dot" aria-hidden="true"><i className="ri-inbox-line" /></span>
                  <span>Tiket dikirim <time className="text-secondary small ms-1">{fmtDateTime(t.created_at)}</time></span>
                </li>
                {timeline.map((h, i) => h.type === 'status' ? (
                  <li key={i} className="ip-tk-event">
                    <span className="ip-tk-dot" aria-hidden="true"><i className="ri-refresh-line" /></span>
                    <span>Status menjadi <strong>{TICKET_STATUS[h.body]?.[0] ?? h.body}</strong> <time className="text-secondary small ms-1">{fmtDateTime(h.at)}</time></span>
                  </li>
                ) : (
                  <li key={i} className={'ip-tk-comment' + (h.mine ? ' is-mine' : '')}>
                    <span className="ip-tk-dot" aria-hidden="true"><i className={h.mine ? 'ri-user-line' : 'ri-customer-service-2-line'} /></span>
                    <div className="ip-tk-bubble">
                      <div className="ip-tk-bubble-head"><strong>{h.author}</strong>{h.mine ? null : <span className="badge text-bg-primary">Tim IT</span>}<time className="text-secondary small ms-auto">{fmtDateTime(h.at)}</time></div>
                      <div className="ip-tk-body">{h.body}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        </div>
        <aside className="col-xl-4 d-grid gap-3 align-content-start">
          <section className="card">
            <div className="card-header fw-semibold"><i className="ri-information-line me-1" aria-hidden="true" />Rincian</div>
            <div className="card-body small">
              <dl className="ip-tk-facts mb-0">
                <dt>Kategori</dt><dd>{t.category_icon ? <i className={t.category_icon + ' me-1 text-secondary'} aria-hidden="true" /> : null}{t.category ?? '-'}</dd>
                <dt>Lokasi</dt><dd>{t.location || '-'}</dd>
                {t.level ? <><dt>Jenjang</dt><dd>{t.level}</dd></> : null}
                <dt>Petugas</dt><dd>{t.assignee ?? 'Belum ditugaskan'}</dd>
                <dt>Dikirim</dt><dd>{fmtDateTime(t.created_at)}</dd>
                <dt>Diperbarui</dt><dd>{fmtDateTime(t.updated_at)}</dd>
                {t.resolved_at ? <><dt>Selesai</dt><dd>{fmtDateTime(t.resolved_at)}</dd></> : null}
              </dl>
            </div>
          </section>
          {t.public_token ? (
            <a className="card text-decoration-none ip-team-stat" href={'/tiket/' + t.public_token} target="_blank" rel="noopener noreferrer">
              <div className="card-body small d-flex align-items-center gap-2">
                <i className="ri-links-line fs-5 text-secondary" aria-hidden="true" />
                <span className="me-auto"><strong className="d-block">Halaman status</strong><span className="text-secondary">Tautan yang juga dikirim lewat email</span></span>
                <i className="ri-external-link-line" aria-hidden="true" />
              </div>
            </a>
          ) : null}
        </aside>
      </div>
    </AdminPage>
  );
}
