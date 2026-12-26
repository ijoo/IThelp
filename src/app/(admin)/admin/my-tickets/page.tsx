// Tiket Saya (pelapor): semua tiket milik akun yang login, per tab status. Tiket yang menunggu jawaban pelapor dan
// tiket selesai yang belum dikonfirmasi tampil paling atas. Data: src/lib/my-tickets.ts.
import { requireStaff } from '@/lib/auth';
import { MY_TABS, myTicketCounts, myTicketList } from '@/lib/my-tickets';
import { pageNumber, qs, readParams, type SearchParams } from '@/lib/page';
import { fmtDateTime, num } from '@/lib/util';
import { AdminPage, Pager, TicketBadge } from '@/components/ui';

export default async function MyTicketsPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireStaff('/admin/my-tickets');
  const p = await readParams(searchParams);
  const f = { tab: (p.tab ?? '') in MY_TABS ? p.tab ?? '' : '', q: (p.q ?? '').trim().slice(0, 80) };
  const page = pageNumber(p);
  const [{ rows, total }, counts] = await Promise.all([myTicketList(session.email!, f, page), myTicketCounts(session.email!)]);
  return (
    <AdminPage title="Tiket Saya" active="/admin/my-tickets" session={session}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <p className="text-secondary mb-0">Pantau tiket Anda, jawab pertanyaan Tim IT, dan konfirmasi bila masalah sudah beres.</p>
        <a className="btn btn-primary" href="/lapor"><i className="ri-add-circle-line me-1" aria-hidden="true" />Buat Tiket</a>
      </div>
      {counts.waiting ? (
        <a className="alert alert-warning d-flex align-items-center gap-2 text-decoration-none" href="/admin/my-tickets?tab=waiting">
          <i className="ri-chat-history-line fs-5" aria-hidden="true" />
          <span className="me-auto"><strong>{counts.waiting} tiket menunggu jawaban Anda.</strong> Tim IT perlu informasi atau konfirmasi agar bisa melanjutkan.</span>
          <i className="ri-arrow-right-line" aria-hidden="true" />
        </a>
      ) : null}
      <ul className="nav nav-pills ip-tk-tabs mb-3">
        {Object.entries(MY_TABS).map(([k, t]) => (
          <li className="nav-item" key={k}>
            <a className={'nav-link' + (f.tab === k ? ' active' : '')} href={'/admin/my-tickets' + qs({ tab: k, q: f.q })} aria-current={f.tab === k ? 'page' : undefined}>
              {t.label} <span className="badge rounded-pill ms-1 ip-tk-count">{num(counts[k] ?? 0)}</span>
            </a>
          </li>
        ))}
      </ul>
      <form className="mb-3 d-flex gap-2" method="get" action="/admin/my-tickets" role="search" style={{ maxWidth: '32rem' }}>
        <input type="hidden" name="tab" value={f.tab} />
        <label className="visually-hidden" htmlFor="my-q">Cari tiket</label>
        <input className="form-control" id="my-q" name="q" type="search" defaultValue={f.q} maxLength={80} placeholder="Cari nomor atau judul tiket" />
        <button className="btn btn-outline-primary" type="submit" aria-label="Cari"><i className="ri-search-line" /></button>
      </form>
      {!rows.length ? (
        <div className="card"><div className="card-body text-center py-5 text-secondary">
          <i className="ri-chat-smile-2-line fs-1 d-block mb-2" aria-hidden="true" />
          {f.q || f.tab ? <>Tidak ada tiket yang cocok. <a href="/admin/my-tickets">Lihat semua tiket</a></>
            : <>Belum ada tiket. Tiket yang Anda kirim dengan akun Google ini akan tampil di sini. <a href="/lapor">Buat tiket</a></>}
        </div></div>
      ) : (
        <ul className="ip-my-list">
          {rows.map((t) => {
            const todo = t.status === 'waiting' ? 'Perlu jawaban Anda' : t.status === 'resolved' ? 'Konfirmasi & beri nilai' : t.status === 'closed' && !t.rating ? 'Beri nilai' : '';
            return (
              <li key={t.id}>
                <a className={'card ip-my-item' + (todo ? ' is-todo' : '')} href={'/admin/my-tickets/' + t.id}>
                  <span className="ip-my-icon" aria-hidden="true"><i className={t.category_icon ?? 'ri-ticket-2-line'} /></span>
                  <span className="ip-my-main">
                    <span className="ip-my-subject">{t.subject}</span>
                    <span className="small text-secondary">
                      {t.code} · {t.category ?? 'Tanpa kategori'} · dikirim {fmtDateTime(t.created_at)}
                      {t.assignee ? ' · ditangani ' + t.assignee : ''}{t.replies ? ' · ' + t.replies + ' pesan' : ''}
                    </span>
                  </span>
                  <span className="ip-my-side">
                    <TicketBadge status={t.status} />
                    {todo ? <span className="ip-my-todo"><i className="ri-arrow-right-circle-line me-1" aria-hidden="true" />{todo}</span>
                      : t.rating ? <span className="small text-secondary" aria-label={'Nilai ' + t.rating + ' dari 5'}>{'★'.repeat(t.rating)}</span>
                        : <span className="small text-secondary">diperbarui {fmtDateTime(t.updated_at)}</span>}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
      <Pager total={total} page={page} query={{ tab: f.tab, q: f.q }} />
    </AdminPage>
  );
}
