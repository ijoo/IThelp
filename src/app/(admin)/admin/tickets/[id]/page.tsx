// Detail tiket (Tim IT/superadmin): uraian, riwayat & percakapan, dan tindak lanjut (status, prioritas, petugas,
// pesan untuk pelapor, catatan internal). Perubahan status bisa memberi tahu pelapor lewat email.
import { notFound } from 'next/navigation';
import { readReopen, requireStaff } from '@/lib/auth';
import { TICKET_CHANNELS, TICKET_STATUS } from '@/lib/config';
import { statusMailReady, mailConfig } from '@/lib/mail';
import { NOTE_MAX, staffUserId, ticketDetail, ticketFilterOptions, type TimelineItem } from '@/lib/tickets';
import { fmtDateTime, int } from '@/lib/util';
import { AdminPage, Csrf, TicketBadge } from '@/components/ui';
import { RATING_LABEL } from '@/lib/my-tickets';

const SOURCE: Record<string, string> = { web: 'Formulir publik (tanpa login)', google: 'Formulir publik (akun Google)', staff: 'Dibuat Tim IT' };
const STATUS_ICON: Record<string, string> = { new: 'ri-inbox-line', in_progress: 'ri-tools-line', waiting: 'ri-chat-history-line', resolved: 'ri-checkbox-circle-line', closed: 'ri-lock-line' };

function Event({ e }: { e: Extract<TimelineItem, { type: 'event' }> }) {
  const who = <strong>{e.author || 'Sistem'}</strong>;
  let what: React.ReactNode;
  if (e.kind === 'status') what = <>mengubah status <TicketBadge status={e.old} /> → <TicketBadge status={e.new} /></>;
  else if (e.kind === 'assignee') what = e.new ? <>menugaskan ke <strong>{e.new}</strong>{e.old ? <> (sebelumnya {e.old})</> : null}</> : <>melepas petugas {e.old}</>;
  else what = e.new ? <>mengubah prioritas menjadi <strong>{e.new}</strong></> : <>mengosongkan prioritas</>;
  return (
    <li className="ip-tk-event">
      <span className="ip-tk-dot" aria-hidden="true"><i className={e.kind === 'status' ? STATUS_ICON[e.new] ?? 'ri-refresh-line' : e.kind === 'assignee' ? 'ri-user-shared-line' : 'ri-flag-line'} /></span>
      <span>{who} {what} <time className="text-secondary small ms-1">{fmtDateTime(e.at)}</time></span>
    </li>
  );
}

function Comment({ c }: { c: Extract<TimelineItem, { type: 'comment' }> }) {
  return (
    <li className={'ip-tk-comment' + (c.internal ? ' is-internal' : c.from_requester ? ' is-requester' : '')}>
      <span className="ip-tk-dot" aria-hidden="true"><i className={c.internal ? 'ri-lock-2-line' : c.from_requester ? 'ri-user-line' : 'ri-chat-1-line'} /></span>
      <div className="ip-tk-bubble">
        <div className="ip-tk-bubble-head">
          <strong>{c.author}</strong>
          <span className={'badge ' + (c.internal ? 'text-bg-warning' : c.from_requester ? 'text-bg-success' : 'text-bg-primary')}>{c.internal ? 'Catatan internal' : c.from_requester ? 'Dari pelapor' : 'Pesan untuk pelapor'}</span>
          <time className="text-secondary small ms-auto">{fmtDateTime(c.at)}</time>
        </div>
        <div className="ip-tk-body">{c.body}</div>
      </div>
    </li>
  );
}

export default async function TicketDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff('/admin/tickets');
  const id = int((await params).id);
  const d = await ticketDetail(id);
  if (!d) notFound();
  const { t, timeline } = d;
  const [opts, me, cfg, reopen] = await Promise.all([
    ticketFilterOptions(), staffUserId(session), mailConfig(),
    readReopen<{ modal: string; data: Record<string, string>; error: string | null }>(),
  ]);
  const mailOn = await statusMailReady(cfg);
  const keep = reopen?.modal === 'ticket' && int(reopen.data?.id) === t.id ? reopen.data : null;
  const val = (k: string, cur: string) => (keep && k in keep ? keep[k] : cur);
  const status = val('status', t.status);
  const canMail = mailOn && t.requester_email !== '';
  const mailWhy = !t.requester_email ? 'Pelapor tidak mencantumkan email, jadi tidak ada email pemberitahuan.'
    : !cfg.enabled ? 'Email belum diaktifkan di Pengaturan > Email.'
      : !cfg.notifyStatus ? 'Email perubahan status dimatikan di Pengaturan > Email.'
        : 'Pengaturan email belum lengkap (Pengaturan > Email).';
  const phone = t.requester_contact.replace(/[^\d+]/g, '');
  const wa = phone.replace(/^\+/, '').replace(/^0/, '62');
  const agents = opts.agents.filter((a) => a.active || a.id === t.assignee_id);
  return (
    <AdminPage title={'Tiket ' + t.code} active="/admin/tickets" session={session}>
      <nav className="mb-2 small" aria-label="Navigasi">
        <a href="/admin/tickets" className="text-decoration-none"><i className="ri-arrow-left-line me-1" aria-hidden="true" />Semua tiket</a>
      </nav>
      <div className="row g-3">
        <div className="col-xl-8 d-grid gap-3 align-content-start">
          <article className="card">
            <div className="card-body">
              <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                <span className="font-monospace fw-semibold text-secondary">{t.code}</span>
                <TicketBadge status={t.status} />
                {t.priority ? <span className={'badge text-bg-' + (t.priority_color || 'secondary')}>{t.priority}</span> : null}
                {t.overdue ? <span className="badge text-bg-danger"><i className="ri-alarm-warning-line me-1" aria-hidden="true" />Lewat target</span> : null}
              </div>
              <h2 className="h4 mb-2 ip-tk-title">{t.subject}</h2>
              <p className="small text-secondary mb-3">
                {t.requester} · {t.category ?? 'Tanpa kategori'}{t.location ? ' · ' + t.location : ''} · dikirim {fmtDateTime(t.created_at)}
              </p>
              <div className="ip-tk-body ip-tk-desc">{t.description || <span className="text-secondary">(Tanpa uraian)</span>}</div>
            </div>
          </article>

          <section className="card" aria-labelledby="tk-history">
            <div className="card-header fw-semibold" id="tk-history"><i className="ri-history-line me-1" aria-hidden="true" />Riwayat &amp; percakapan</div>
            <div className="card-body">
              <ol className="ip-tk-timeline">
                <li className="ip-tk-event">
                  <span className="ip-tk-dot" aria-hidden="true"><i className="ri-add-line" /></span>
                  <span>{t.source === 'staff'
                    ? <><strong>{t.creator || 'Tim IT'}</strong> mencatat tiket atas nama <strong>{t.requester}</strong>{t.channel ? ' (' + (TICKET_CHANNELS[t.channel]?.[2] ?? t.channel) + ')' : ''}</>
                    : <><strong>{t.requester}</strong> mengirim tiket ({SOURCE[t.source] ?? t.source})</>} <time className="text-secondary small ms-1">{fmtDateTime(t.created_at)}</time>
                    {t.mail_sent_at ? <span className="d-block small text-secondary"><i className="ri-mail-check-line" aria-hidden="true" /> Nomor tiket dikirim ke email pelapor {fmtDateTime(t.mail_sent_at)}</span> : null}
                  </span>
                </li>
                {timeline.map((x) => x.type === 'event' ? <Event key={'e' + x.id} e={x} /> : <Comment key={'c' + x.id} c={x} />)}
              </ol>
            </div>
          </section>

          <form className="card" id="tindak" method="post" action="/do/admin/tickets" data-ticket-form={t.status} data-draft={'ticket-' + t.id} data-draft-restore={keep ? '' : undefined}>
            <Csrf session={session} />
            <input type="hidden" name="id" value={t.id} />
            <input type="hidden" name="version" value={t.version} />
            <input type="hidden" name="action" value="update" />
            <div className="card-header fw-semibold"><i className="ri-reply-line me-1" aria-hidden="true" />Tindak lanjut</div>
            <div className="card-body">
              {keep && reopen?.error ? <div className="alert alert-danger py-2" role="alert">{reopen.error}</div> : null}
              <fieldset className="mb-3">
                <legend className="form-label fs-6 mb-1">Status</legend>
                <div className="ip-tk-status" role="radiogroup">
                  {Object.entries(TICKET_STATUS).map(([k, [label]]) => (
                    <span key={k}>
                      <input type="radio" className="btn-check" name="status" id={'st-' + k} value={k} defaultChecked={status === k} autoComplete="off" />
                      <label className={'btn btn-sm ip-tk-st is-' + k} htmlFor={'st-' + k}><i className={STATUS_ICON[k] + ' me-1'} aria-hidden="true" />{label}</label>
                    </span>
                  ))}
                </div>
              </fieldset>
              <div className="row g-3 mb-3">
                <div className="col-sm-6">
                  <label className="form-label" htmlFor="tk-priority">Prioritas</label>
                  <select className="form-select" id="tk-priority" name="priority_id" defaultValue={val('priority_id', String(t.priority_id ?? ''))}>
                    <option value="">Belum diatur</option>
                    {opts.priorities.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div className="col-sm-6">
                  <label className="form-label" htmlFor="tk-assignee">Petugas</label>
                  <select className="form-select" id="tk-assignee" name="assignee_id" defaultValue={val('assignee_id', String(t.assignee_id ?? ''))}>
                    <option value="">Belum ditugaskan</option>
                    {agents.map((a) => <option key={a.id} value={a.id}>{a.name}{a.id === me ? ' (saya)' : ''}{a.active ? '' : ' (nonaktif)'}</option>)}
                  </select>
                  {!agents.length ? <div className="form-text">Belum ada Tim IT. {session.kind === 'pin' ? <a href="/admin/users">Tambah di Pengguna &amp; Peran</a> : null}</div> : null}
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label" htmlFor="tk-note"><i className="ri-chat-1-line me-1 text-primary" aria-hidden="true" />Pesan untuk pelapor <span className="text-secondary" data-note-optional="">(opsional)</span><span className="text-danger" data-note-required="" hidden>(wajib untuk Menunggu pelapor)</span></label>
                <textarea className="form-control" id="tk-note" name="note" rows={3} maxLength={NOTE_MAX} defaultValue={keep?.note ?? ''}
                  placeholder="Terlihat pelapor di halaman status tiket dan di email pemberitahuan." />
              </div>
              <div className="mb-3">
                <label className="form-label" htmlFor="tk-internal"><i className="ri-lock-2-line me-1 text-warning" aria-hidden="true" />Catatan internal <span className="text-secondary">(hanya Tim IT)</span></label>
                <textarea className="form-control ip-tk-internal" id="tk-internal" name="internal" rows={2} maxLength={NOTE_MAX} defaultValue={keep?.internal ?? ''}
                  placeholder="Mis. langkah yang sudah dicoba, nomor seri, vendor." />
              </div>
              {canMail ? (
                <div className="form-check">
                  <input className="form-check-input" type="checkbox" id="tk-mail" name="send_mail" value="1" defaultChecked={keep ? keep.send_mail === '1' : true} />
                  <label className="form-check-label" htmlFor="tk-mail">Kirim email ke pelapor (<span className="text-break">{t.requester_email}</span>) bila status berubah</label>
                </div>
              ) : <p className="small text-secondary mb-0"><i className="ri-mail-close-line me-1" aria-hidden="true" />{mailWhy}</p>}
            </div>
            <div className="card-footer d-flex flex-wrap gap-2 align-items-center">
              <button className="btn btn-primary" type="submit"><i className="ri-save-line me-1" aria-hidden="true" />Simpan</button>
              <span className="small text-secondary">Diperbarui {fmtDateTime(t.updated_at)}</span>
            </div>
          </form>
        </div>

        <aside className="col-xl-4 d-grid gap-3 align-content-start">
          {me && t.assignee_id !== me && t.status !== 'closed' ? (
            <form className="card border-primary-subtle" method="post" action="/do/admin/tickets">
              <Csrf session={session} />
              <input type="hidden" name="id" value={t.id} />
              <input type="hidden" name="version" value={t.version} />
              <input type="hidden" name="action" value="take" />
              <div className="card-body d-flex align-items-center gap-2">
                <span className="small flex-grow-1">{t.assignee ? <>Ditangani <strong>{t.assignee}</strong>.</> : 'Belum ada petugas.'}{t.status === 'new' ? ' Status menjadi Diproses.' : ''}</span>
                <button className="btn btn-outline-primary btn-sm text-nowrap" type="submit"><i className="ri-hand me-1" aria-hidden="true" />Ambil tiket</button>
              </div>
            </form>
          ) : null}
          {t.rating ? (
            <section className="card">
              <div className="card-body">
                <div className="small text-secondary mb-1"><i className="ri-star-smile-line me-1" aria-hidden="true" />Penilaian pelapor{t.rated_at ? ' · ' + fmtDateTime(t.rated_at) : ''}</div>
                <span className="ip-stars-static" aria-label={'Nilai ' + t.rating + ' dari 5'}>{'★'.repeat(t.rating)}<span>{'★'.repeat(5 - t.rating)}</span></span>
                <span className="ms-2 fw-semibold">{RATING_LABEL[t.rating]}</span>
                {t.rating_note ? <p className="small mb-0 mt-1">“{t.rating_note}”</p> : null}
              </div>
            </section>
          ) : null}
          <section className="card" aria-labelledby="tk-req">
            <div className="card-header fw-semibold" id="tk-req"><i className="ri-user-line me-1" aria-hidden="true" />Pelapor</div>
            <div className="card-body">
              <p className="fw-semibold mb-2">{t.requester}</p>
              <ul className="list-unstyled small d-grid gap-2 mb-0">
                <li><i className="ri-mail-line me-2 text-secondary" aria-hidden="true" />{t.requester_email ? <a className="text-break" href={'mailto:' + t.requester_email + '?subject=' + encodeURIComponent('[' + t.code + '] ' + t.subject)}>{t.requester_email}</a> : <span className="text-secondary">Tanpa email</span>}</li>
                <li><i className="ri-phone-line me-2 text-secondary" aria-hidden="true" />{phone.length >= 8 ? <><a href={'tel:' + phone}>{t.requester_contact}</a> · <a href={'https://wa.me/' + wa} target="_blank" rel="noopener noreferrer">WhatsApp</a></> : t.requester_contact || <span className="text-secondary">Tanpa No. HP</span>}</li>
                {t.level ? <li><i className="ri-node-tree me-2 text-secondary" aria-hidden="true" />Jenjang {t.level}</li> : null}
                <li><i className={((t.channel ? TICKET_CHANNELS[t.channel]?.[1] : null) ?? 'ri-login-box-line') + ' me-2 text-secondary'} aria-hidden="true" />{SOURCE[t.source] ?? t.source}{t.channel ? ' · ' + (TICKET_CHANNELS[t.channel]?.[2] ?? t.channel) : ''}</li>
              </ul>
            </div>
          </section>
          <section className="card" aria-labelledby="tk-info">
            <div className="card-header fw-semibold" id="tk-info"><i className="ri-information-line me-1" aria-hidden="true" />Detail</div>
            <div className="card-body">
              <dl className="ip-tk-facts mb-0 small">
                <dt>Kategori</dt><dd>{t.category_icon ? <i className={t.category_icon + ' me-1'} aria-hidden="true" /> : null}{t.category ?? '-'}</dd>
                <dt>Lokasi</dt><dd>{t.location || '-'}</dd>
                <dt>Petugas</dt><dd>{t.assignee ?? <span className="text-secondary">Belum ditugaskan</span>}</dd>
                <dt>Dikirim</dt><dd>{fmtDateTime(t.created_at)}</dd>
                <dt>Tanggapan pertama</dt><dd>{t.first_response_at ? fmtDateTime(t.first_response_at) : <span className="text-secondary">Belum</span>}</dd>
                <dt>Target selesai</dt><dd className={t.overdue ? 'text-danger fw-semibold' : ''}>{t.due_at ? fmtDateTime(t.due_at) : <span className="text-secondary">Atur prioritas</span>}</dd>
                {t.resolved_at ? <><dt>Selesai</dt><dd>{fmtDateTime(t.resolved_at)}</dd></> : null}
                {t.closed_at ? <><dt>Ditutup</dt><dd>{fmtDateTime(t.closed_at)}</dd></> : null}
              </dl>
              {t.public_token ? (
                <a className="btn btn-light btn-sm mt-3" href={'/tiket/' + t.public_token} target="_blank" rel="noopener noreferrer">
                  <i className="ri-external-link-line me-1" aria-hidden="true" />Halaman status pelapor
                </a>
              ) : null}
            </div>
          </section>
        </aside>
      </div>
    </AdminPage>
  );
}
