// Daftar tiket untuk menu Tiket (Semua, Baru, Diproses, Menunggu Pelapor, Selesai). Satu komponen, tab per status.
import { requireStaff } from '@/lib/auth';
import { pageNumber, qs, readParams, type SearchParams } from '@/lib/page';
import { TICKET_VIEWS, staffUserId, ticketCounts, ticketFilterOptions, ticketList, type TicketView } from '@/lib/tickets';
import { fmtDateTime, int, num } from '@/lib/util';
import { AdminPage, Empty, Pager, SortTh, TicketBadge } from '@/components/ui';

const HINT: Record<TicketView, string> = {
  all: 'Semua tiket dari pelapor, terbaru diperbarui dulu.',
  new: 'Tiket yang belum ditanggapi, terlama dulu. Buka tiket lalu Ambil atau tugaskan ke petugas.',
  progress: 'Tiket yang sedang dikerjakan Tim IT.',
  waiting: 'Tiket yang menunggu jawaban atau konfirmasi pelapor.',
  done: 'Tiket yang sudah selesai atau ditutup.',
};

export async function TicketListPage({ view, searchParams }: { view: TicketView; searchParams: SearchParams }) {
  const v = TICKET_VIEWS[view];
  const session = await requireStaff(v.url);
  const p = await readParams(searchParams);
  const f = {
    q: (p.q ?? '').trim().slice(0, 80),
    category: int(p.category),
    priority: p.priority === 'none' ? -1 : int(p.priority),
    assignee: p.assignee === 'me' || p.assignee === 'none' ? p.assignee : String(int(p.assignee) || ''),
    sort: p.sort ?? '',
  };
  const page = pageNumber(p);
  const me = await staffUserId(session);
  const [{ rows, total }, counts, opts] = await Promise.all([ticketList(view, f, page, me), ticketCounts(), ticketFilterOptions()]);
  // Parameter filter yang dipertahankan saat pindah tab / halaman / urutan.
  const filterQuery = { q: f.q, category: f.category || '', priority: p.priority === 'none' ? 'none' : f.priority || '', assignee: f.assignee };
  const filtered = Boolean(f.q || f.category || f.priority || f.assignee);
  const def = view === 'new' ? 'created' : '-updated';
  return (
    <AdminPage title={v.title} active={v.url} session={session}>
      <ul className="nav nav-pills ip-tk-tabs mb-3" aria-label="Status tiket">
        {(Object.keys(TICKET_VIEWS) as TicketView[]).map((k) => (
          <li className="nav-item" key={k}>
            <a className={'nav-link' + (k === view ? ' active' : '')} aria-current={k === view ? 'page' : undefined} href={TICKET_VIEWS[k].url + qs(filterQuery)}>
              <i className={TICKET_VIEWS[k].icon + ' me-1'} aria-hidden="true" />{k === 'all' ? 'Semua' : k === 'done' ? 'Selesai' : TICKET_VIEWS[k].title.replace('Tiket ', '')}
              <span className="badge rounded-pill ms-1 ip-tk-count">{num(counts[k])}</span>
            </a>
          </li>
        ))}
      </ul>

      <form className="card mb-3" method="get" action={v.url} role="search">
        <div className="card-body row g-2 align-items-end">
          <div className="col-md-4">
            <label className="form-label small mb-1" htmlFor="tk-q">Cari</label>
            <input className="form-control" id="tk-q" name="q" type="search" defaultValue={f.q} maxLength={80} placeholder="Nomor tiket, judul, atau pelapor" />
          </div>
          <div className="col-6 col-md-2">
            <label className="form-label small mb-1" htmlFor="tk-cat">Kategori</label>
            <select className="form-select" id="tk-cat" name="category" defaultValue={f.category || ''}>
              <option value="">Semua</option>
              {opts.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="col-6 col-md-2">
            <label className="form-label small mb-1" htmlFor="tk-prio">Prioritas</label>
            <select className="form-select" id="tk-prio" name="priority" defaultValue={p.priority === 'none' ? 'none' : f.priority || ''}>
              <option value="">Semua</option>
              <option value="none">Belum diatur</option>
              {opts.priorities.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </div>
          <div className="col-6 col-md-2">
            <label className="form-label small mb-1" htmlFor="tk-asg">Petugas</label>
            <select className="form-select" id="tk-asg" name="assignee" defaultValue={f.assignee}>
              <option value="">Semua</option>
              {me ? <option value="me">Tiket saya</option> : null}
              <option value="none">Belum ditugaskan</option>
              {opts.agents.map((a) => <option key={a.id} value={a.id}>{a.name}{a.active ? '' : ' (nonaktif)'}</option>)}
            </select>
          </div>
          <div className="col-6 col-md-2 d-flex gap-2">
            <button className="btn btn-primary flex-grow-1" type="submit"><i className="ri-filter-3-line me-1" aria-hidden="true" />Terapkan</button>
            {filtered ? <a className="btn btn-light" href={v.url} aria-label="Hapus filter" title="Hapus filter"><i className="ri-close-line" /></a> : null}
          </div>
        </div>
      </form>

      <div className="card">
        <div className="card-body">
          <p className="small text-secondary mb-2">{HINT[view]}</p>
          <div className="table-responsive">
            <table className="table align-middle mb-0 ip-tk-table">
              <thead>
                <tr>
                  <SortTh query={filterQuery} current={f.sort} def={def} k="code" label="No. tiket" labels={['lama-baru', 'baru-lama']} />
                  <th>Judul &amp; pelapor</th>
                  <th className="d-none d-lg-table-cell">Kategori</th>
                  <SortTh query={filterQuery} current={f.sort} def={def} k="priority" label="Prioritas" labels={['rendah-tinggi', 'tinggi-rendah']} />
                  <th className="d-none d-md-table-cell">Petugas</th>
                  <th>Status</th>
                  <SortTh query={filterQuery} current={f.sort} def={def} k={view === 'new' ? 'created' : 'updated'} label={view === 'new' ? 'Dikirim' : 'Diperbarui'} labels={['lama-baru', 'baru-lama']} />
                </tr>
              </thead>
              <tbody>
                {!rows.length ? (
                  <Empty cols={7}>
                    {filtered ? <>Tidak ada tiket yang cocok dengan filter. <a href={v.url}>Hapus filter</a></>
                      : view === 'new' ? <><i className="ri-cup-line me-1" aria-hidden="true" />Tidak ada tiket baru. Semua sudah ditanggapi.</>
                        : 'Belum ada tiket di sini.'}
                  </Empty>
                ) : null}
                {rows.map((t) => (
                  <tr key={t.id} className={t.overdue ? 'ip-tk-overdue' : undefined}>
                    <td className="text-nowrap"><a className="fw-semibold font-monospace" href={'/admin/tickets/' + t.id}>{t.code}</a></td>
                    <td className="ip-tk-subject">
                      <a className="text-reset fw-semibold d-block text-truncate" href={'/admin/tickets/' + t.id}>{t.subject}</a>
                      <span className="small text-secondary">
                        {t.requester}
                        {t.comments ? <span className="ms-2" title={t.comments + ' pesan/catatan'}><i className="ri-chat-3-line" aria-hidden="true" /> {t.comments}</span> : null}
                      </span>
                    </td>
                    <td className="d-none d-lg-table-cell small">{t.category_icon ? <i className={t.category_icon + ' me-1 text-secondary'} aria-hidden="true" /> : null}{t.category ?? '-'}</td>
                    <td>
                      {t.priority ? <span className={'badge text-bg-' + (t.priority_color || 'secondary')}>{t.priority}</span> : <span className="small text-secondary">-</span>}
                      {t.overdue ? <span className="d-block small text-danger fw-semibold mt-1" title={'Target selesai ' + fmtDateTime(t.due_at)}><i className="ri-alarm-warning-line" aria-hidden="true" /> Lewat target</span> : null}
                    </td>
                    <td className="d-none d-md-table-cell small">{t.assignee ?? <span className="text-secondary">Belum ditugaskan</span>}</td>
                    <td><TicketBadge status={t.status} /></td>
                    <td className="text-nowrap small">{fmtDateTime(view === 'new' ? t.created_at : t.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager total={total} page={page} query={{ ...filterQuery, sort: f.sort }} />
        </div>
      </div>
    </AdminPage>
  );
}
