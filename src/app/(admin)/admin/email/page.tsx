// Pengaturan > Email (khusus superadmin/PIN): SMTP (pilihan penyedia siap pakai) atau SMTP2GO API, dan email uji.
// Dipakai untuk mengirim nomor tiket ke pelapor setelah tiket dikirim dari /lapor.
import { requireStaff } from '@/lib/auth';
import { all } from '@/lib/db';
import { MAIL_PRESETS, SECURITY_LABEL, TEAM_EXTRA_MAX, isApi, mailConfig, mailIncomplete, type Security } from '@/lib/mail';
import { AdminPage, Csrf, json } from '@/components/ui';

export default async function EmailPage() {
  const session = await requireStaff('/admin/email');
  const [c, recent, agents] = await Promise.all([
    mailConfig(),
    all<{ at: string; level: string; message: string; detail: string }>(
      "SELECT to_char(at AT TIME ZONE current_setting('TimeZone'), 'YYYY-MM-DD HH24:MI') AS at, level, message, detail FROM app_logs WHERE source = 'email' ORDER BY id DESC LIMIT 5"),
    all<{ email: string; name: string }>("SELECT email::text AS email, name FROM users WHERE role = 'agent' AND active ORDER BY name, email"),
  ]);
  const teamCount = new Set([...agents.map((a) => a.email.toLowerCase()), ...c.teamExtra]).size;
  const missing = mailIncomplete(c);
  const api = isApi(c);
  const preset = MAIL_PRESETS[c.provider];
  // Belum pernah diisi: tampilkan nilai bawaan penyedia terpilih.
  const host = c.host || preset.host || '';
  const port = c.host ? c.port : preset.port ?? '';
  const security = c.host ? c.security : preset.security ?? c.security;
  const presetData = Object.fromEntries(Object.entries(MAIL_PRESETS).map(([k, p]) => [k, { transport: p.transport, host: p.host ?? '', port: p.port ?? '', security: p.security ?? '', user: p.user ?? '', note: p.note }]));
  const status = !c.enabled ? ['secondary', 'ri-mail-close-line', 'Nonaktif: nomor tiket tidak dikirim lewat email.']
    : missing ? ['warning', 'ri-error-warning-line', 'Aktif, tetapi belum lengkap: ' + missing]
      : !c.notifyTicket && !c.notifyTeam && !c.notifyStatus ? ['secondary', 'ri-mail-close-line', 'Aktif, tetapi semua pengiriman dimatikan.']
        : ['success', 'ri-mail-check-line', 'Aktif: ' + [
          c.notifyTicket ? 'nomor tiket dikirim ke email pelapor' : '',
          c.notifyStatus ? 'pelapor diberi tahu saat status berubah' : '',
          c.notifyTeam ? (teamCount ? 'tiket baru diberitahukan ke Tim IT (' + teamCount + ' penerima)' : 'pemberitahuan Tim IT belum punya penerima') : '',
        ].filter(Boolean).join('; ') + '.'];
  return (
    <AdminPage title="Email" active="/admin/email" session={session}>
      <div className={'alert alert-' + status[0] + ' d-flex align-items-center gap-2'} role="status">
        <i className={status[1] + ' fs-5'} aria-hidden="true" /><div>{status[2]}</div>
      </div>
      <div className="row g-3">
        <div className="col-xl-7">
          <form className="card" method="post" action="/do/admin/email" autoComplete="off" data-mail-form="" data-mail-presets={json(presetData)}>
            <Csrf session={session} />
            <input type="hidden" name="action" value="save" />
            <div className="card-header fw-semibold"><i className="ri-mail-settings-line me-1" aria-hidden="true" />Pengiriman email</div>
            <div className="card-body">
              <div className="form-check form-switch mb-2">
                <input className="form-check-input" type="checkbox" role="switch" id="mail-enabled" name="enabled" defaultChecked={c.enabled} />
                <label className="form-check-label fw-semibold" htmlFor="mail-enabled">Aktifkan email</label>
              </div>
              <div className="form-check mb-3 ms-1">
                <input className="form-check-input" type="checkbox" id="mail-notify" name="notify_ticket" defaultChecked={c.notifyTicket} />
                <label className="form-check-label" htmlFor="mail-notify">Kirim nomor tiket ke email pelapor setelah tiket dikirim</label>
                <div className="form-text">Tujuannya email akun Google pelapor, atau email yang diisi di formulir bila Login Google belum diatur.</div>
              </div>
              <div className="form-check mb-3 ms-1">
                <input className="form-check-input" type="checkbox" id="mail-status" name="notify_status" defaultChecked={c.notifyStatus} />
                <label className="form-check-label" htmlFor="mail-status">Kirim email ke pelapor saat status tiket berubah</label>
                <div className="form-text">Berisi status baru dan pesan Tim IT. Tim IT bisa melewatinya per perubahan (centang di halaman tiket).</div>
              </div>
              <div className="form-check mb-2 ms-1">
                <input className="form-check-input" type="checkbox" id="mail-team" name="notify_team" defaultChecked={c.notifyTeam} />
                <label className="form-check-label" htmlFor="mail-team">Beri tahu Tim IT setiap ada tiket baru</label>
                <div className="form-text">
                  Dikirim ke semua <a href="/admin/users">Tim IT aktif</a>
                  {agents.length ? ' (' + agents.length + ': ' + agents.slice(0, 4).map((a) => a.name || a.email).join(', ') + (agents.length > 4 ? ', …' : '') + ')' : ' (belum ada)'}
                  {' '}ditambah alamat di bawah. Balasan ke email ini langsung sampai ke pelapor bila ia mencantumkan email.
                </div>
              </div>
              <div className="mb-3 ms-4">
                <label className="form-label small" htmlFor="mail-team-extra">Alamat tambahan <span className="text-secondary">(opsional, maks. {TEAM_EXTRA_MAX}, pisahkan dengan koma)</span></label>
                <input className="form-control" id="mail-team-extra" name="team_extra" type="email" multiple maxLength={2000} defaultValue={c.teamExtra.join(', ')} placeholder="it@sekolah.sch.id, kepala.it@sekolah.sch.id" />
              </div>

              <div className="mb-3">
                <label className="form-label" htmlFor="mail-provider">Penyedia</label>
                <select className="form-select" id="mail-provider" name="provider" defaultValue={c.provider} data-mail-preset="">
                  {Object.entries(MAIL_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
                </select>
                <div className="form-text" data-mail-note="">{preset.note}</div>
              </div>

              <div data-mail-show="smtp" hidden={api}>
                <div className="row g-3 mb-3">
                  <div className="col-sm-6">
                    <label className="form-label" htmlFor="mail-host">Host SMTP</label>
                    <input className="form-control" id="mail-host" name="host" maxLength={120} defaultValue={host} placeholder="smtp.contoh.com" />
                  </div>
                  <div className="col-sm-2">
                    <label className="form-label" htmlFor="mail-port">Port</label>
                    <input className="form-control" id="mail-port" name="port" inputMode="numeric" maxLength={5} defaultValue={port} placeholder="587" />
                  </div>
                  <div className="col-sm-4">
                    <label className="form-label" htmlFor="mail-security">Keamanan</label>
                    <select className="form-select" id="mail-security" name="security" defaultValue={security}>
                      {(Object.keys(SECURITY_LABEL) as Security[]).map((k) => <option key={k} value={k}>{SECURITY_LABEL[k]}</option>)}
                    </select>
                  </div>
                </div>
                <div className="row g-3 mb-3">
                  <div className="col-sm-6">
                    <label className="form-label" htmlFor="mail-user">Username</label>
                    <input className="form-control" id="mail-user" name="user" maxLength={200} defaultValue={c.user} autoComplete="off" />
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label" htmlFor="mail-pass">Password</label>
                    <input className="form-control" id="mail-pass" name="pass" type="password" maxLength={500} autoComplete="new-password"
                      placeholder={c.pass ? '•••••••• (tersimpan; kosongkan bila tidak diganti)' : ''} />
                    {c.pass ? (
                      <div className="form-check mt-1">
                        <input className="form-check-input" type="checkbox" id="mail-clear-pass" name="clear_pass" />
                        <label className="form-check-label small" htmlFor="mail-clear-pass">Hapus password tersimpan</label>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="mb-3" data-mail-show="api" hidden={!api}>
                <label className="form-label" htmlFor="mail-api-key">API Key SMTP2GO</label>
                <input className="form-control" id="mail-api-key" name="api_key" type="password" maxLength={500} autoComplete="new-password"
                  placeholder={c.apiKey ? '•••••••• (tersimpan; kosongkan bila tidak diganti)' : 'api-…'} />
                {c.apiKey ? (
                  <div className="form-check mt-1">
                    <input className="form-check-input" type="checkbox" id="mail-clear-key" name="clear_api_key" />
                    <label className="form-check-label small" htmlFor="mail-clear-key">Hapus API Key tersimpan</label>
                  </div>
                ) : null}
              </div>

              <div className="row g-3 mb-1">
                <div className="col-sm-6">
                  <label className="form-label" htmlFor="mail-from">Email pengirim</label>
                  <input className="form-control" id="mail-from" name="from_email" type="email" maxLength={120} defaultValue={c.fromEmail} placeholder="helpdesk@sekolah.sch.id" />
                  <div className="form-text">Harus diizinkan/terverifikasi di penyedia (domain atau alamat).</div>
                </div>
                <div className="col-sm-6">
                  <label className="form-label" htmlFor="mail-from-name">Nama pengirim</label>
                  <input className="form-control" id="mail-from-name" name="from_name" maxLength={80} defaultValue={c.fromName} placeholder="IT Helpdesk" />
                </div>
                <div className="col-sm-6">
                  <label className="form-label" htmlFor="mail-reply">Balas ke (Reply-To) <span className="text-secondary">(opsional)</span></label>
                  <input className="form-control" id="mail-reply" name="reply_to" type="email" maxLength={120} defaultValue={c.replyTo} placeholder="tim.it@sekolah.sch.id" />
                  <div className="form-text">Bila pelapor membalas email, balasan masuk ke alamat ini.</div>
                </div>
              </div>
            </div>
            <div className="card-footer d-flex gap-2">
              <button className="btn btn-primary" type="submit"><i className="ri-save-line me-1" aria-hidden="true" />Simpan</button>
            </div>
          </form>
        </div>

        <div className="col-xl-5 d-grid gap-3 align-content-start">
          <form className="card" id="test" method="post" action="/do/admin/email">
            <Csrf session={session} />
            <input type="hidden" name="action" value="test" />
            <div className="card-header fw-semibold"><i className="ri-send-plane-line me-1" aria-hidden="true" />Kirim email uji</div>
            <div className="card-body">
              <p className="small text-secondary">Memakai pengaturan yang sudah <strong>disimpan</strong>. Bisa dicoba walau email belum diaktifkan.</p>
              <label className="form-label" htmlFor="test-to">Kirim ke</label>
              <div className="input-group">
                <input className="form-control" id="test-to" name="test_to" type="email" maxLength={120} required placeholder="nama@sekolah.sch.id" />
                <button className="btn btn-outline-primary" type="submit">Kirim uji</button>
              </div>
            </div>
          </form>
          <section className="card">
            <div className="card-header fw-semibold d-flex align-items-center">
              <i className="ri-history-line me-1" aria-hidden="true" />Pengiriman terakhir
              <a className="ms-auto small fw-normal" href="/admin/logs?source=email">Lihat log</a>
            </div>
            <div className="card-body">
              {recent.length ? (
                <ul className="list-unstyled mb-0 small d-grid gap-2">
                  {recent.map((r, i) => (
                    <li key={i} className="d-flex gap-2">
                      <i className={r.level === 'error' ? 'ri-close-circle-line text-danger' : 'ri-checkbox-circle-line text-success'} aria-hidden="true" />
                      <span>
                        <span className="text-secondary">{r.at}</span> · {r.message}
                        {r.detail ? <span className={'d-block text-break ' + (r.level === 'error' ? 'text-danger' : 'text-secondary')}>{r.detail}</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="small text-secondary mb-0">Belum ada email yang dikirim.</p>}
            </div>
          </section>
          <section className="card">
            <div className="card-header fw-semibold"><i className="ri-question-line me-1" aria-hidden="true" />Tips</div>
            <div className="card-body small">
              <ul className="mb-0 ps-3 d-grid gap-1">
                <li>Gagal terhubung? Banyak VPS memblokir port 25, dan sebagian memblokir 465/587. Coba port 2525 (SMTP2GO), atau pilih <strong>SMTP2GO (API HTTPS)</strong>.</li>
                <li>Supaya tidak masuk Spam, verifikasi domain pengirim (SPF dan DKIM) di penyedia.</li>
                <li>Password dan API Key disimpan di database, jadi ikut di file backup. Simpan backup di tempat aman.</li>
              </ul>
            </div>
          </section>
        </div>
      </div>
    </AdminPage>
  );
}
