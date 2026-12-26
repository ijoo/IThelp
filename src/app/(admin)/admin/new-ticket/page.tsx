// Tiket > Buat Tiket (Tim IT/superadmin): mencatat laporan atas nama pelapor yang melapor lewat telepon, WhatsApp,
// datang langsung, dll. Bisa langsung dengan status, prioritas, dan petugas. Handler: '/admin/new-ticket'.
import { readReopen, requireStaff } from '@/lib/auth';
import { all } from '@/lib/db';
import { TICKET_CHANNELS } from '@/lib/config';
import { TICKET_LIMITS, formOptions } from '@/lib/helpdesk';
import { mailConfig, mailIncomplete, teamRecipients } from '@/lib/mail';
import { staffUserId, ticketFilterOptions } from '@/lib/tickets';
import { AdminPage, Csrf, json } from '@/components/ui';

const STATUSES: [string, string, string][] = [
  ['new', 'Baru', 'Masuk antrean, belum ditangani.'],
  ['in_progress', 'Diproses', 'Langsung dikerjakan petugas yang dipilih.'],
  ['resolved', 'Selesai', 'Sudah beres saat itu juga (mis. dibantu lewat telepon).'],
];

export default async function NewTicketPage() {
  const session = await requireStaff('/admin/new-ticket');
  const [opts, staff, me, cfg, team, people, reopen] = await Promise.all([
    formOptions(), ticketFilterOptions(), staffUserId(session), mailConfig(), teamRecipients(),
    all<{ email: string; name: string }>(`SELECT email::text AS email, COALESCE(NULLIF(name, ''), '') AS name FROM users WHERE active ORDER BY name, email LIMIT 2000`),
    readReopen<{ modal: string; data: Record<string, string>; error: string | null }>(),
  ]);
  const keep: Record<string, string> = reopen?.modal === 'new-ticket' ? reopen.data ?? {} : {};
  const has = Object.keys(keep).length > 0;
  const mailOn = cfg.enabled && cfg.notifyTicket && !mailIncomplete(cfg);
  const teamOthers = team.filter((e) => e !== session.email);
  const agents = staff.agents.filter((a) => a.active);
  const status = keep.status || 'new';
  return (
    <AdminPage title="Buat Tiket" active="/admin/new-ticket" session={session}>
      <p className="text-secondary mb-3" style={{ maxWidth: '46rem' }}>
        Catat laporan yang masuk lewat telepon, WhatsApp, atau datang langsung atas nama pelapor. Pelapor juga bisa membuat
        tiket sendiri di <a href="/lapor" target="_blank" rel="noopener">halaman publik</a>.
      </p>
      <form method="post" action="/do/admin/new-ticket" data-new-ticket="" data-people={json(people)} data-draft="new-ticket" data-draft-restore={has ? '' : undefined}>
        <Csrf session={session} />
        <div className="row g-3">
          <div className="col-xl-8 d-grid gap-3 align-content-start">
            <section className="card" aria-labelledby="nt-req">
              <div className="card-header fw-semibold" id="nt-req"><i className="ri-user-line me-1" aria-hidden="true" />Pelapor</div>
              <div className="card-body">
                <div className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="nt-email">Email <span className="text-secondary">(opsional)</span></label>
                    <input className="form-control" id="nt-email" name="requester_email" type="email" maxLength={TICKET_LIMITS.email} list="nt-people" autoComplete="off"
                      defaultValue={keep.requester_email ?? ''} placeholder="Ketik untuk mencari pengguna terdaftar" />
                    <datalist id="nt-people">
                      {people.map((p) => <option key={p.email} value={p.email}>{p.name}</option>)}
                    </datalist>
                    <div className="form-text">Untuk email nomor tiket dan pemberitahuan status. Email pengguna terdaftar mengisi nama otomatis.</div>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="nt-name">Nama pelapor <span className="text-danger" aria-hidden="true">*</span></label>
                    <input className="form-control" id="nt-name" name="requester_name" maxLength={TICKET_LIMITS.name} required defaultValue={keep.requester_name ?? ''} />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="nt-contact">No. HP / WA <span className="text-secondary">(opsional)</span></label>
                    <input className="form-control" id="nt-contact" name="requester_contact" type="tel" inputMode="tel" maxLength={TICKET_LIMITS.contact} defaultValue={keep.requester_contact ?? ''} />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label" htmlFor="nt-level">Jenjang <span className="text-secondary">(opsional)</span></label>
                    <select className="form-select" id="nt-level" name="level_id" defaultValue={keep.level_id ?? ''}>
                      <option value="">-</option>
                      {opts.levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </select>
                  </div>
                  <fieldset className="col-12">
                    <legend className="form-label fs-6 mb-1">Diterima lewat <span className="text-danger" aria-hidden="true">*</span></legend>
                    <div className="ip-tk-status">
                      {Object.entries(TICKET_CHANNELS).map(([k, [label, icon]], i) => (
                        <span key={k}>
                          <input type="radio" className="btn-check" name="channel" id={'ch-' + k} value={k} required={i === 0} defaultChecked={(keep.channel || 'phone') === k} />
                          <label className="btn btn-sm ip-tk-st is-new" htmlFor={'ch-' + k}><i className={icon + ' me-1'} aria-hidden="true" />{label}</label>
                        </span>
                      ))}
                    </div>
                  </fieldset>
                </div>
              </div>
            </section>

            <section className="card" aria-labelledby="nt-problem">
              <div className="card-header fw-semibold" id="nt-problem"><i className="ri-file-text-line me-1" aria-hidden="true" />Masalah</div>
              <div className="card-body">
                <div className="mb-3">
                  <label className="form-label" htmlFor="nt-subject">Judul <span className="text-danger" aria-hidden="true">*</span></label>
                  <input className="form-control" id="nt-subject" name="subject" maxLength={TICKET_LIMITS.subject} required defaultValue={keep.subject ?? ''} placeholder="Mis. Proyektor kelas 7A tidak menyala" />
                </div>
                <fieldset className="mb-3">
                  <legend className="form-label fs-6 mb-1">Kategori <span className="text-danger" aria-hidden="true">*</span></legend>
                  <div className="ip-tk-status">
                    {opts.categories.map((cat, i) => (
                      <span key={cat.id}>
                        <input type="radio" className="btn-check" name="category_id" id={'nc-' + cat.id} value={cat.id} required={i === 0} defaultChecked={keep.category_id === String(cat.id)} />
                        <label className="btn btn-sm ip-tk-st is-new" htmlFor={'nc-' + cat.id}><i className={cat.icon + ' me-1'} aria-hidden="true" />{cat.name}</label>
                      </span>
                    ))}
                  </div>
                </fieldset>
                <div className="mb-3">
                  <label className="form-label" htmlFor="nt-location">Lokasi / ruangan <span className="text-secondary">(opsional)</span></label>
                  <input className="form-control" id="nt-location" name="location" maxLength={TICKET_LIMITS.location} list="nt-locations" defaultValue={keep.location ?? ''} />
                  <datalist id="nt-locations">{opts.locations.map((l) => <option key={l.name} value={l.name}>{l.building}</option>)}</datalist>
                </div>
                <div>
                  <label className="form-label" htmlFor="nt-desc">Uraian <span className="text-secondary">(opsional)</span></label>
                  <textarea className="form-control" id="nt-desc" name="description" rows={5} maxLength={TICKET_LIMITS.description} defaultValue={keep.description ?? ''}
                    placeholder="Apa yang dilaporkan pelapor, sejak kapan, pesan galat, dsb." />
                </div>
              </div>
            </section>
          </div>

          <aside className="col-xl-4 d-grid gap-3 align-content-start">
            <section className="card" aria-labelledby="nt-handle">
              <div className="card-header fw-semibold" id="nt-handle"><i className="ri-settings-4-line me-1" aria-hidden="true" />Penanganan</div>
              <div className="card-body">
                <fieldset className="mb-3">
                  <legend className="form-label fs-6 mb-1">Status awal</legend>
                  {STATUSES.map(([k, label, hint]) => (
                    <div className="form-check mb-1" key={k}>
                      <input className="form-check-input" type="radio" name="status" id={'ns-' + k} value={k} defaultChecked={status === k} />
                      <label className="form-check-label" htmlFor={'ns-' + k}><strong>{label}</strong> <span className="small text-secondary d-block">{hint}</span></label>
                    </div>
                  ))}
                </fieldset>
                <div className="mb-3">
                  <label className="form-label" htmlFor="nt-priority">Prioritas</label>
                  <select className="form-select" id="nt-priority" name="priority_id" defaultValue={keep.priority_id ?? ''}>
                    <option value="">Belum diatur</option>
                    {staff.priorities.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor="nt-assignee">Petugas</label>
                  <select className="form-select" id="nt-assignee" name="assignee_id" defaultValue={has ? keep.assignee_id ?? '' : me ? String(me) : ''}>
                    <option value="">Belum ditugaskan</option>
                    {agents.map((a) => <option key={a.id} value={a.id}>{a.name}{a.id === me ? ' (saya)' : ''}</option>)}
                  </select>
                  <div className="form-text">{agents.length ? 'Wajib dipilih untuk status Diproses.' : 'Belum ada pengguna Tim IT.'}</div>
                </div>
              </div>
            </section>
            <section className="card" aria-labelledby="nt-notify">
              <div className="card-header fw-semibold" id="nt-notify"><i className="ri-mail-send-line me-1" aria-hidden="true" />Pemberitahuan</div>
              <div className="card-body small">
                {mailOn ? (
                  <div className="form-check mb-2">
                    <input className="form-check-input" type="checkbox" id="nt-send" name="send_mail" value="1" defaultChecked={has ? keep.send_mail === '1' : true} />
                    <label className="form-check-label" htmlFor="nt-send">Kirim nomor tiket ke email pelapor (bila diisi)</label>
                  </div>
                ) : <p className="text-secondary mb-2"><i className="ri-mail-close-line me-1" aria-hidden="true" />Email nomor tiket belum aktif (Pengaturan &gt; Email).</p>}
                {teamOthers.length ? (
                  <div className="form-check mb-0">
                    <input className="form-check-input" type="checkbox" id="nt-team" name="notify_team" value="1" defaultChecked={has ? keep.notify_team === '1' : false} />
                    <label className="form-check-label" htmlFor="nt-team">Beri tahu Tim IT lewat email ({teamOthers.length} penerima)</label>
                  </div>
                ) : null}
              </div>
            </section>
            <div className="d-grid">
              <button className="btn btn-primary btn-lg" type="submit"><i className="ri-add-circle-line me-1" aria-hidden="true" />Buat Tiket</button>
            </div>
          </aside>
        </div>
      </form>
    </AdminPage>
  );
}
