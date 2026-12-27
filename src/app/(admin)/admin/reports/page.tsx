// Laporan (Tim IT/superadmin): ringkasan tiket per periode, tren, rincian, dan ekspor CSV. Data: src/lib/reports.ts.
import { requireStaff } from '@/lib/auth';
import { readParams, qs, type SearchParams } from '@/lib/page';
import { PRESETS, fmtDay, readPeriod, reportData, type Breakdown } from '@/lib/reports';
import { hoursText } from '@/lib/team';
import { num } from '@/lib/util';
import { AdminPage, PriorityBadge } from '@/components/ui';

function pct(a: number, b: number): string {
  return b ? Math.round((a / b) * 100) + '%' : '-';
}

/** Tabel rincian dengan batang satu warna (jumlah tiket masuk) sebagai pembanding cepat. */
function BreakdownTable({ title, icon, rows, first }: { title: string; icon: string; rows: Breakdown[]; first: string }) {
  const max = Math.max(1, ...rows.map((r) => r.created));
  return (
    <section className="card h-100">
      <div className="card-header fw-semibold"><i className={icon + ' me-1'} aria-hidden="true" />{title}</div>
      <div className="card-body">
        {!rows.length ? <p className="text-secondary small mb-0">Tidak ada tiket pada periode ini.</p> : (
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0 ip-rep-table">
              <thead><tr><th>{first}</th><th className="text-end">Masuk</th><th className="text-end">Selesai</th><th className="text-end">Aktif</th><th className="text-end text-nowrap">Rata-rata selesai</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key || r.name}>
                    <td>
                      <span className="d-block text-truncate" style={{ maxWidth: '14rem' }}>{r.icon ? <i className={r.icon + ' me-1 text-secondary'} aria-hidden="true" /> : null}{r.name}</span>
                      <span className="ip-rep-bar" aria-hidden="true"><span style={{ width: (r.created / max) * 100 + '%' }} /></span>
                    </td>
                    <td className="text-end fw-semibold">{num(r.created)}</td>
                    <td className="text-end">{num(r.resolved)}</td>
                    <td className="text-end">{num(r.open)}</td>
                    <td className="text-end text-nowrap">{hoursText(r.avg_resolve_hours)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireStaff('/admin/reports');
  const p = await readParams(searchParams);
  const per = readPeriod(p);
  const d = await reportData(per);
  const s = d.summary;
  const maxDay = Math.max(1, ...d.series.map((x) => x.created));
  const bucketLabel = d.bucket === 'day' ? 'per hari' : d.bucket === 'week' ? 'per minggu' : 'per bulan';
  const tick = Math.max(1, Math.ceil(d.series.length / 8)); // label sumbu: paling banyak ±8
  const short = (x: string) => {
    const [, m, day] = x.split('-');
    return d.bucket === 'month' ? fmtDay(x).split(' ').slice(1).join(' ') : Number(day) + '/' + Number(m);
  };
  const kpis: [string, string, string, string][] = [
    ['ri-inbox-archive-line', 'Tiket masuk', num(s.created), s.open_from_period ? num(s.open_from_period) + ' masih aktif' : 'semua sudah ditangani'],
    ['ri-checkbox-circle-line', 'Tiket selesai', num(s.resolved), 'diselesaikan dalam periode ini'],
    ['ri-time-line', 'Rata-rata tanggapan pertama', hoursText(s.avg_response_hours), 'dari tiket dikirim'],
    ['ri-timer-line', 'Rata-rata penyelesaian', hoursText(s.avg_resolve_hours), 'dari tiket dikirim sampai selesai'],
    ['ri-star-smile-line', 'Penilaian pelapor', s.avg_rating ? s.avg_rating.toLocaleString('id-ID') + ' / 5' : '-', s.rated ? 'dari ' + num(s.rated) + ' penilaian' : 'belum ada penilaian'],
    ['ri-shield-check-line', 'Selesai tepat target', pct(s.sla_met, s.sla_total), s.sla_total ? num(s.sla_met) + ' dari ' + num(s.sla_total) + ' tiket berprioritas' : 'belum ada tiket berprioritas yang selesai'],
  ];
  const maxSource = Math.max(1, ...d.sources.map((x) => x.created));
  return (
    <AdminPage title="Laporan" active="/admin/reports" session={session}>
      <form className="card mb-3" method="get" action="/admin/reports">
        <div className="card-body d-flex flex-wrap align-items-end gap-2">
          <div>
            <label className="form-label small mb-1" htmlFor="rep-preset">Periode</label>
            <select className="form-select" id="rep-preset" name="preset" defaultValue={per.preset === 'custom' ? '' : per.preset} data-rep-preset="">
              {Object.entries(PRESETS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              <option value="">Pilih tanggal…</option>
            </select>
          </div>
          <div>
            <label className="form-label small mb-1" htmlFor="rep-from">Dari</label>
            <input className="form-control" type="date" id="rep-from" name="from" defaultValue={per.from} />
          </div>
          <div>
            <label className="form-label small mb-1" htmlFor="rep-to">Sampai</label>
            <input className="form-control" type="date" id="rep-to" name="to" defaultValue={per.to} />
          </div>
          <button className="btn btn-primary" type="submit"><i className="ri-filter-3-line me-1" aria-hidden="true" />Tampilkan</button>
          <a className="btn btn-outline-primary ms-md-auto" href={'/reports/export' + qs({ from: per.from, to: per.to })}><i className="ri-file-excel-2-line me-1" aria-hidden="true" />Unduh CSV</a>
        </div>
        <div className="card-footer small text-secondary">{per.label}: {fmtDay(per.from)} – {fmtDay(per.to)} · tiket aktif saat ini: {num(s.open_now)}</div>
      </form>

      <div className="ip-rep-kpis mb-3">
        {kpis.map(([icon, label, value, hint]) => (
          <div className="card" key={label}>
            <div className="card-body">
              <div className="small text-secondary"><i className={icon + ' me-1'} aria-hidden="true" />{label}</div>
              <div className="fs-3 fw-semibold ip-team-num">{value}</div>
              <div className="small text-secondary">{hint}</div>
            </div>
          </div>
        ))}
      </div>

      <section className="card mb-3" aria-labelledby="rep-trend">
        <div className="card-header fw-semibold d-flex flex-wrap gap-2" id="rep-trend">
          <span><i className="ri-bar-chart-line me-1" aria-hidden="true" />Tiket masuk {bucketLabel}</span>
          <span className="ms-auto small fw-normal text-secondary">Arahkan kursor ke batang untuk melihat angka</span>
        </div>
        <div className="card-body">
          {s.created || s.resolved ? (
            <>
              <div className="ip-rep-chart" role="img" aria-label={`Grafik tiket masuk ${bucketLabel}, total ${s.created}. Rincian angka ada di tabel di bawah grafik.`}>
                <div className="ip-rep-axis" aria-hidden="true"><span>{num(maxDay)}</span><span>{num(Math.round(maxDay / 2))}</span><span>0</span></div>
                <div className="ip-rep-cols" style={{ gridTemplateColumns: `repeat(${d.series.length}, minmax(0, 1fr))` }}>
                  {d.series.map((x, i) => (
                    <div className="ip-rep-col" key={x.d} tabIndex={0} data-tip={`${d.bucket === 'day' ? fmtDay(x.d) : (d.bucket === 'week' ? 'Minggu ' : '') + fmtDay(x.d)}: ${x.created} masuk, ${x.resolved} selesai`}>
                      <span className="ip-rep-colbar" style={{ height: (x.created / maxDay) * 100 + '%' }} />
                      <span className="ip-rep-x" aria-hidden="true">{i % tick === 0 ? short(x.d) : ''}</span>
                    </div>
                  ))}
                </div>
              </div>
              <details className="mt-3 small">
                <summary className="text-secondary">Tampilkan sebagai tabel</summary>
                <div className="table-responsive mt-2" style={{ maxHeight: '18rem' }}>
                  <table className="table table-sm mb-0">
                    <thead><tr><th>{d.bucket === 'day' ? 'Tanggal' : d.bucket === 'week' ? 'Minggu mulai' : 'Bulan'}</th><th className="text-end">Masuk</th><th className="text-end">Selesai</th></tr></thead>
                    <tbody>{d.series.map((x) => <tr key={x.d}><td>{fmtDay(x.d)}</td><td className="text-end">{x.created}</td><td className="text-end">{x.resolved}</td></tr>)}</tbody>
                  </table>
                </div>
              </details>
            </>
          ) : <p className="text-secondary mb-0">Belum ada tiket pada periode ini.</p>}
        </div>
      </section>

      <div className="row g-3 mb-3">
        <div className="col-xl-6"><BreakdownTable title="Per kategori" icon="ri-price-tag-3-line" rows={d.byCategory} first="Kategori" /></div>
        <div className="col-xl-6"><BreakdownTable title="Per petugas" icon="ri-user-settings-line" rows={d.byAgent} first="Petugas" /></div>
        <div className="col-xl-6"><BreakdownTable title="Per jenjang" icon="ri-node-tree" rows={d.byLevel} first="Jenjang" /></div>
        <div className="col-xl-6">
          <section className="card h-100">
            <div className="card-header fw-semibold"><i className="ri-timer-flash-line me-1" aria-hidden="true" />Per prioritas &amp; ketepatan target</div>
            <div className="card-body">
              {!d.byPriority.length ? <p className="text-secondary small mb-0">Tidak ada tiket pada periode ini.</p> : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead><tr><th>Prioritas</th><th className="text-end">Masuk</th><th className="text-end">Selesai</th><th className="text-end text-nowrap">Tepat target</th><th className="text-end text-nowrap">Rata-rata selesai</th></tr></thead>
                    <tbody>
                      {d.byPriority.map((r) => (
                        <tr key={r.key || r.name}>
                          <td>{r.color ? <PriorityBadge name={r.name} color={r.color} /> : <span className="text-secondary">{r.name}</span>}</td>
                          <td className="text-end fw-semibold">{num(r.created)}</td>
                          <td className="text-end">{num(r.resolved)}</td>
                          <td className="text-end">{r.sla_total ? pct(r.sla_met, r.sla_total) + ' (' + r.sla_met + '/' + r.sla_total + ')' : '-'}</td>
                          <td className="text-end text-nowrap">{hoursText(r.avg_resolve_hours)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="small text-secondary mt-2 mb-0">Tepat target = selesai sebelum batas waktu prioritas (Pengaturan prioritas/SLA bawaan).</p>
            </div>
          </section>
        </div>
      </div>

      <section className="card" aria-labelledby="rep-src">
        <div className="card-header fw-semibold" id="rep-src"><i className="ri-route-line me-1" aria-hidden="true" />Asal tiket</div>
        <div className="card-body">
          {!d.sources.length ? <p className="text-secondary small mb-0">Tidak ada tiket pada periode ini.</p> : (
            <ul className="ip-dash-bars ip-rep-src">
              {d.sources.map((x) => (
                <li key={x.key}>
                  <span className="ip-dash-bar-label"><i className={x.icon} aria-hidden="true" />{x.name}</span>
                  <span className="ip-rep-bar ip-rep-bar-lg" aria-hidden="true"><span style={{ width: (x.created / maxSource) * 100 + '%' }} /></span>
                  <span className="text-end fw-semibold">{num(x.created)} <span className="small text-secondary fw-normal">({pct(x.created, s.created)})</span></span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <p className="small text-secondary mt-3 mb-0">
        <i className="ri-information-line me-1" aria-hidden="true" />Masuk = tiket yang dikirim dalam periode; Selesai = tiket yang diselesaikan dalam periode (bisa dikirim sebelumnya);
        Aktif = tiket dari periode ini yang belum selesai.
      </p>
    </AdminPage>
  );
}
