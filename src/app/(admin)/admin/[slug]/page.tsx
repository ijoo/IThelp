// Halaman menu yang belum dikerjakan: tampilkan rencana isinya ("Segera hadir"). Saat menu dikerjakan, buat folder
// halaman sendiri (mis. src/app/(admin)/admin/tickets/page.tsx); rute statis itu otomatis menang atas [slug].
import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/auth';
import { PLACEHOLDERS } from '@/lib/config';
import { own } from '@/lib/util';
import { AdminPage } from '@/components/ui';

export default async function ComingSoon({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!own(PLACEHOLDERS, slug)) notFound();
  const path = '/admin/' + slug;
  const session = await requireStaff(path);
  const p = PLACEHOLDERS[slug];
  return (
    <AdminPage title={p.title} active={path} session={session}>
      <section className="ip-soon card">
        <div className="card-body">
          <span className="ip-soon-icon" aria-hidden="true"><i className={p.icon} /></span>
          <div>
            <span className="badge text-bg-warning mb-2">Segera hadir</span>
            <h2 className="h4 mb-2">{p.title}</h2>
            <p className="text-secondary mb-3">Menu ini sedang disiapkan. Rencana isinya:</p>
            <ul className="ip-soon-plan">
              {p.plan.map((x) => <li key={x}><i className="ri-checkbox-blank-circle-line" aria-hidden="true" />{x}</li>)}
            </ul>
            <a className="btn btn-light" href="/admin"><i className="ri-arrow-left-line me-1" />Kembali ke {session.role === 'requester' ? 'Beranda' : 'Dashboard'}</a>
          </div>
        </div>
      </section>
    </AdminPage>
  );
}
