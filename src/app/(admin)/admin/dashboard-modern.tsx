// Dashboard IThelp. Gaya di public/assets/css/dashboard.css (kelas .ip-dash).
import { formatBytes } from '@/lib/backup';
import { APP_VERSION, TICKET_STATUS } from '@/lib/config';
import type { StatusCounts, TicketBrief } from '@/lib/helpdesk';
import { uptimeText, type ServerInfo, type Usage } from '@/lib/server-info';
import { num } from '@/lib/util';
import { STATE, backupState, fmt } from './server-status';

function pct(n: number, total: number): number {
  return total > 0 ? Math.round((n / total) * 100) : 0;
}

function Meter({ u, text }: { u: Usage; text?: string }) {
  const level = u.pct >= 90 ? 'is-danger' : u.pct >= 75 ? 'is-warning' : '';
  return (
    <div className={'ip-dash-meter ' + level}>
      <div className="ip-dash-meter-head">
        <span>{u.label}</span>
        <span className="ip-dash-num"><span className="ip-dash-muted">{text ?? `${formatBytes(u.used)} / ${formatBytes(u.total)}`}</span> <strong>{u.pct}%</strong></span>
      </div>
      <div className="ip-dash-track" role="progressbar" aria-label={u.label} aria-valuenow={u.pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: Math.max(u.pct, 1) + '%' }} />
      </div>
    </div>
  );
}

function ServerCard({ info, admin }: { info: ServerInfo; admin: boolean }) {
  const b = info.backup;
  const [bText, bClass] = backupState(b);
  const down = info.services.filter((x) => x.state !== 'running' && x.state !== 'active' && !x.optional);
  const d = b.drive;
  return (
    <section className="ip-dash-card ip-dash-server" aria-labelledby="dash-server">
      <header className="ip-dash-card-head">
        <div>
          <h2 id="dash-server" className="ip-dash-title"><i className="ri-server-line" aria-hidden="true" />Server</h2>
          <p className="ip-dash-meta">{info.hostname} · {info.os} · hidup {uptimeText(info.uptime)} · IThelp v{APP_VERSION}</p>
        </div>
        <span className={'ip-dash-pill ' + (down.length ? 'is-danger' : 'is-ok')}>
          <i className={down.length ? 'ri-error-warning-line' : 'ri-checkbox-circle-line'} aria-hidden="true" />
          {down.length ? `${down.length} layanan perlu dicek` : 'Semua layanan normal'}
        </span>
      </header>
      <div className="ip-dash-server-grid">
        <div className="ip-dash-server-col">
          <h3 className="ip-dash-sub">Sumber daya</h3>
          {info.cpuPct === null ? <p className="ip-dash-muted small">CPU: tidak terbaca.</p>
            : <Meter u={{ label: 'CPU', total: 100, used: info.cpuPct, pct: info.cpuPct }} text={`${info.cpus} core`} />}
          {info.ram ? <Meter u={info.ram} /> : <p className="ip-dash-muted small">RAM: tidak terbaca.</p>}
          {info.swap ? <Meter u={info.swap} /> : null}
          {info.disks.map((u) => <Meter key={u.label} u={u} />)}
          <dl className="ip-dash-facts">
            <div><dt>Beban (1/5/15 mnt)</dt><dd className="ip-dash-num">{info.load.map((x) => x.toFixed(2)).join(' / ')}</dd></div>
            <div><dt>Aplikasi IThelp</dt><dd className="ip-dash-num">{formatBytes(info.appRss)}</dd></div>
            <div><dt>Database</dt><dd className="ip-dash-num">{info.dbSize === null ? '-' : formatBytes(info.dbSize)}</dd></div>
            {info.swap ? null : <div><dt>Swap</dt><dd>tidak ada</dd></div>}
          </dl>
          {info.cpuModel ? <p className="ip-dash-muted small mb-0">{info.cpuModel}</p> : null}
        </div>
        <div className="ip-dash-server-col">
          <h3 className="ip-dash-sub">Layanan</h3>
          <ul className="ip-dash-services">
            {info.services.map((x) => {
              const tone = x.optional ? 'is-muted' : x.state === 'running' || x.state === 'active' ? 'is-ok'
                : x.state === 'expiring' ? 'is-warning' : x.state === 'missing' ? 'is-muted' : 'is-danger';
              return (
                <li key={x.unit} className={tone}>
                  <span className="ip-dash-dot" aria-hidden="true" />
                  <span className="ip-dash-svc">
                    <span className="ip-dash-svc-name">{x.label}</span>
                    <span className="ip-dash-muted">
                      {x.until ? 'berlaku s/d ' + fmt.format(new Date(x.until))
                        : x.state === 'running' && x.detail ? 'sejak ' + fmt.format(new Date(x.detail))
                        : x.detail}
                    </span>
                  </span>
                  <span className="ip-dash-svc-state">{STATE[x.state][0]}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="ip-dash-server-col">
          <div className="ip-dash-sub-row">
            <h3 className="ip-dash-sub">Backup</h3>
            <span className={'badge ' + bClass}>{bText}</span>
          </div>
          <dl className="ip-dash-kv">
            <div>
              <dt>Harian terakhir</dt>
              <dd>{b.lastDaily ? <>{fmt.format(b.lastDaily.time)} <span className="ip-dash-muted">· {formatBytes(b.lastDaily.size)}</span></> : 'Belum ada'}</dd>
            </div>
            <div><dt>Berikutnya</dt><dd>{b.nextRun ? fmt.format(b.nextRun) : 'Jadwal tidak aktif'}</dd></div>
            <div>
              <dt>Google Drive</dt>
              <dd>
                {!d.connected ? 'Belum dihubungkan'
                  : !d.lastAt ? 'Terhubung, belum pernah backup'
                  : <>{fmt.format(new Date(d.lastAt))} · {d.lastStatus === 'ok'
                    ? <span className="text-success">berhasil</span>
                    : <span className="text-danger" title={d.lastMessage}>gagal</span>}</>}
              </dd>
            </div>
            <div><dt>Backup lokal</dt><dd className="ip-dash-num">{b.count} file <span className="ip-dash-muted">· {formatBytes(b.totalSize)}</span></dd></div>
          </dl>
          {admin ? (
            <div className="ip-dash-links">
              <a href="/admin/backup">Backup &amp; Restore<i className="ri-arrow-right-line" aria-hidden="true" /></a>
              <a href="/admin/logs?source=backup">Log backup<i className="ri-arrow-right-line" aria-hidden="true" /></a>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** Warna segmen per status tiket (memakai token warna dashboard yang sudah ada, termasuk tema gelap). */
const TONE: Record<string, string> = { new: 'assigned', in_progress: 'repair', waiting: 'problem', resolved: 'available', closed: 'other' };

function Tiles({ counts, base, items }: { counts: StatusCounts; base: string; items: [key: keyof StatusCounts, label: string, icon: string, href: string, tone: string][] }) {
  return (
    <div className="ip-dash-tiles">
      {items.map(([k, label, icon, href, tone]) => (
        <a key={k} className={'ip-dash-card ip-dash-tile is-' + tone} href={base + href}>
          <span className="ip-dash-tile-icon" aria-hidden="true"><i className={icon} /></span>
          <span className="ip-dash-big ip-dash-num">{num(counts[k])}</span>
          <span className="ip-dash-muted">{label}</span>
        </a>
      ))}
    </div>
  );
}

function TicketList({ rows, empty, staff }: { rows: TicketBrief[]; empty: React.ReactNode; staff: boolean }) {
  if (!rows.length) return <div className="ip-dash-empty">{empty}</div>;
  return (
    <ul className="ip-dash-tickets">
      {rows.map((t) => (
        <li key={t.id}>
          <span className={'ip-dash-swatch is-' + (TONE[t.status] ?? 'other')} aria-hidden="true" />
          <span className="ip-dash-ticket-main">
            {staff ? <a className="ip-dash-ticket-subject" href={'/admin/tickets/' + t.id}>{t.subject}</a> : <span className="ip-dash-ticket-subject">{t.subject}</span>}
            <span className="ip-dash-muted">
              {t.code} · {staff ? t.requester + ' · ' : ''}{t.category ?? 'Tanpa kategori'} · {t.created_at}
            </span>
          </span>
          {t.priority ? <span className={'badge text-bg-' + (t.priority_color || 'secondary')}>{t.priority}</span> : null}
          <span className="ip-dash-ticket-status">{TICKET_STATUS[t.status]?.[0] ?? t.status}</span>
        </li>
      ))}
    </ul>
  );
}

type StaffData = {
  counts: StatusCounts;
  unassigned: TicketBrief[];
  byCategory: { id: number; name: string; icon: string; open: number; month: number }[];
  agents: { id: number; name: string; open: number; resolved_week: number }[];
  byPriority: { id: number; name: string; color: string; open: number }[];
};

export function StaffDashboard({ data, server, admin }: { data: StaffData; server: ServerInfo | null; admin: boolean }) {
  const c = data.counts;
  const openTotal = c.new + c.in_progress + c.waiting;
  const maxCat = Math.max(1, ...data.byCategory.map((x) => x.open));
  return (
    <div className="ip-dash">
      <Tiles counts={c} base="/admin/" items={[
        ['new', 'Tiket baru', 'ri-inbox-line', 'tickets-new', 'assigned'],
        ['in_progress', 'Sedang diproses', 'ri-loader-2-line', 'tickets-progress', 'repair'],
        ['waiting', 'Menunggu pelapor', 'ri-chat-history-line', 'tickets-waiting', 'problem'],
        ['resolved_today', 'Selesai hari ini', 'ri-checkbox-circle-line', 'tickets-done', 'available'],
      ]} />
      <div className="ip-dash-grid-2">
        <section className="ip-dash-card" aria-labelledby="dash-queue">
          <header className="ip-dash-card-head">
            <h2 id="dash-queue" className="ip-dash-title"><i className="ri-alarm-warning-line" aria-hidden="true" />Perlu ditangani</h2>
            <a className="ip-dash-more" href="/admin/tickets-new">Semua tiket baru<i className="ri-arrow-right-line" aria-hidden="true" /></a>
          </header>
          <p className="ip-dash-muted small mb-2">Tiket aktif yang belum punya petugas, terlama dulu.</p>
          <TicketList rows={data.unassigned} staff empty={<><i className="ri-cup-line" aria-hidden="true" /><strong>Tidak ada antrean.</strong><span>Semua tiket aktif sudah punya petugas.</span></>} />
        </section>
        <section className="ip-dash-card" aria-labelledby="dash-cat">
          <header className="ip-dash-card-head">
            <h2 id="dash-cat" className="ip-dash-title"><i className="ri-price-tag-3-line" aria-hidden="true" />Tiket aktif per kategori</h2>
            <span className="ip-dash-count ip-dash-num">{num(openTotal)}</span>
          </header>
          <ul className="ip-dash-bars">
            {data.byCategory.map((x) => (
              <li key={x.id} className={x.open ? '' : 'is-zero'}>
                <span className="ip-dash-bar-label"><i className={x.icon} aria-hidden="true" />{x.name}</span>
                <span className="ip-dash-bar-track" aria-hidden="true"><span style={{ width: (x.open / maxCat) * 100 + '%' }} /></span>
                <span className="ip-dash-num ip-dash-bar-n" title={x.month + ' tiket dalam 30 hari terakhir'}>{num(x.open)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="ip-dash-grid-2">
        <section className="ip-dash-card" aria-labelledby="dash-team">
          <header className="ip-dash-card-head">
            <h2 id="dash-team" className="ip-dash-title"><i className="ri-team-line" aria-hidden="true" />Beban Tim IT</h2>
            <a className="ip-dash-more" href="/admin/team">Tim IT<i className="ri-arrow-right-line" aria-hidden="true" /></a>
          </header>
          {data.agents.length ? (
            <ul className="ip-dash-list">
              {data.agents.map((a) => (
                <li key={a.id} className={a.open ? '' : 'is-zero'}>
                  <a href="/admin/team">
                    <span><i className="ri-user-settings-line" aria-hidden="true" />{a.name}<span className="ip-dash-muted small">· {num(a.resolved_week)} selesai minggu ini</span></span>
                    <span className="ip-dash-num" title="Tiket aktif">{num(a.open)}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <div className="ip-dash-empty">
              <i className="ri-user-add-line" aria-hidden="true" /><strong>Belum ada petugas Tim IT.</strong>
              <span>{admin ? <>Daftarkan email Tim IT di <a href="/admin/users">Pengaturan &gt; Pengguna &amp; Peran</a>.</> : 'Superadmin mendaftarkan email Tim IT di Pengaturan.'}</span>
            </div>
          )}
        </section>
        <section className="ip-dash-card" aria-labelledby="dash-prio">
          <header className="ip-dash-card-head">
            <h2 id="dash-prio" className="ip-dash-title"><i className="ri-timer-flash-line" aria-hidden="true" />Tiket aktif per prioritas</h2>
            <a className="ip-dash-more" href="/admin/priorities">Prioritas &amp; SLA<i className="ri-arrow-right-line" aria-hidden="true" /></a>
          </header>
          <ul className="ip-dash-list">
            {data.byPriority.map((p) => (
              <li key={p.id} className={p.open ? '' : 'is-zero'}>
                <a href="/admin/tickets">
                  <span><span className={'badge text-bg-' + p.color}>{p.name}</span></span>
                  <span className="ip-dash-num">{num(p.open)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {server ? <ServerCard info={server} admin={admin} /> : null}
    </div>
  );
}

export function RequesterDashboard({ name, counts, recent }: { name: string; counts: StatusCounts; recent: TicketBrief[] }) {
  return (
    <div className="ip-dash">
      <section className="ip-dash-card ip-dash-hero">
        <div>
          <h2 className="ip-dash-hero-title">Halo, {name}</h2>
          <p className="ip-dash-muted mb-0">Ada kendala perangkat, aplikasi, jaringan, atau akun? Sampaikan ke Tim IT, kami tindak lanjuti.</p>
        </div>
        <a className="btn btn-primary btn-lg" href="/lapor"><i className="ri-add-circle-line me-1" />Buat Tiket</a>
      </section>
      <Tiles counts={counts} base="/admin/" items={[
        ['new', 'Menunggu ditanggapi', 'ri-inbox-line', 'my-tickets', 'assigned'],
        ['in_progress', 'Sedang diproses', 'ri-loader-2-line', 'my-tickets', 'repair'],
        ['waiting', 'Perlu jawaban Anda', 'ri-chat-history-line', 'my-tickets', 'problem'],
        ['resolved', 'Selesai', 'ri-checkbox-circle-line', 'my-tickets', 'available'],
      ]} />
      <section className="ip-dash-card" aria-labelledby="dash-mine">
        <header className="ip-dash-card-head">
          <h2 id="dash-mine" className="ip-dash-title"><i className="ri-file-list-2-line" aria-hidden="true" />Tiket terakhir saya</h2>
          <a className="ip-dash-more" href="/admin/my-tickets">Semua tiket saya<i className="ri-arrow-right-line" aria-hidden="true" /></a>
        </header>
        <TicketList rows={recent} staff={false} empty={<><i className="ri-chat-smile-2-line" aria-hidden="true" /><strong>Belum ada tiket.</strong><span>Tiket yang Anda buat akan tampil di sini beserta statusnya.</span></>} />
      </section>
      <a className="ip-dash-card ip-dash-kb" href="/kb">
        <i className="ri-book-open-line" aria-hidden="true" />
        <span><strong>Cari solusi dulu?</strong><span className="ip-dash-muted d-block">Basis Pengetahuan berisi panduan masalah yang sering terjadi.</span></span>
        <i className="ri-arrow-right-line ms-auto" aria-hidden="true" />
      </a>
    </div>
  );
}
