// Status tiket lewat tautan rahasia /tiket/<token> (diberikan setelah tiket terkirim). Tanpa login; tanpa catatan internal.
import { notFound, redirect } from 'next/navigation';
import { getSession, readFlash } from '@/lib/auth';
import { identity, setupDone } from '@/lib/settings';
import { ticketByToken } from '@/lib/helpdesk';
import { TICKET_STATUS } from '@/lib/config';
import { PublicShell } from '@/components/public';

export const metadata = { title: 'Status Tiket | IT Helpdesk', referrer: 'no-referrer' };

const STEPS: [key: string, label: string, icon: string][] = [
  ['new', 'Diterima', 'ri-inbox-line'],
  ['in_progress', 'Diproses', 'ri-tools-line'],
  ['resolved', 'Selesai', 'ri-checkbox-circle-line'],
];

export default async function TicketStatusPage({ params }: { params: Promise<{ token: string }> }) {
  if (!(await setupDone())) redirect('/setup');
  const token = (await params).token;
  const t = await ticketByToken(token);
  if (!t) notFound();
  const [id, session, flash] = await Promise.all([identity(), getSession(), readFlash()]);
  // waiting = masih diproses (menunggu jawaban pelapor); closed = sesudah selesai.
  const pos = { new: 0, in_progress: 1, waiting: 1, resolved: 2, closed: 2 }[t.status] ?? 0;
  const [label, cls] = TICKET_STATUS[t.status] ?? [t.status, 'text-bg-secondary'];
  return (
    <PublicShell id={id} session={session} active="" flash={flash} narrow>
      <div className="ip-pub-wrap ip-pub-page ip-pub-narrow">
        <article className="ip-pub-card ip-pub-ticket">
          <header className="ip-pub-ticket-head">
            <div>
              <p className="ip-pub-ticket-code">{t.code}</p>
              <h1 className="ip-pub-h1">{t.subject}</h1>
            </div>
            <span className={'badge ' + cls + ' ip-pub-ticket-badge'}>{label}</span>
          </header>
          <ol className="ip-pub-track" aria-label="Perjalanan tiket">
            {STEPS.map(([k, l, icon], i) => (
              <li key={k} className={i < pos ? 'is-done' : i === pos ? 'is-current' : ''} aria-current={i === pos ? 'step' : undefined}>
                <span className="ip-pub-track-dot" aria-hidden="true"><i className={i < pos ? 'ri-check-line' : icon} /></span>
                <span>{l}</span>
              </li>
            ))}
          </ol>
          {t.status === 'waiting' ? (
            <div className="alert alert-warning"><i className="ri-chat-history-line me-2" aria-hidden="true" />Tim IT menunggu jawaban atau konfirmasi dari Anda. Cek email/HP Anda, atau hubungi Tim IT.</div>
          ) : null}
          <dl className="ip-pub-facts">
            <div><dt>Pelapor</dt><dd>{t.requester}</dd></div>
            <div><dt>Kategori</dt><dd>{t.category ?? '-'}</dd></div>
            <div><dt>Lokasi</dt><dd>{t.location || '-'}</dd></div>
            <div><dt>Petugas</dt><dd>{t.assignee ?? 'Belum ditugaskan'}</dd></div>
            <div><dt>Dikirim</dt><dd>{t.created_at}</dd></div>
            <div><dt>{t.resolved_at ? 'Selesai' : 'Diperbarui'}</dt><dd>{t.resolved_at ?? t.updated_at}</dd></div>
          </dl>
          <h2 className="ip-pub-h3">Uraian</h2>
          <div className="ip-pub-article-body">{t.description}</div>
        </article>
        <div className="ip-pub-card ip-pub-save">
          <i className="ri-bookmark-line" aria-hidden="true" />
          <span><strong>Simpan tautan halaman ini</strong><span className="ip-pub-muted d-block small">Siapa pun yang punya tautan ini bisa melihat status tiket. Jangan dibagikan.</span></span>
          <button className="btn btn-light ms-auto" type="button" data-copy-url=""><i className="ri-file-copy-line me-1" aria-hidden="true" /><span>Salin tautan</span></button>
        </div>
      </div>
    </PublicShell>
  );
}
