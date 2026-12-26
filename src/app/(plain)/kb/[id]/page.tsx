// Satu artikel Basis Pengetahuan (hanya yang terbit). Isi ditampilkan sebagai teks biasa (baris baru dipertahankan).
import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { identity, setupDone } from '@/lib/settings';
import { kbArticle } from '@/lib/helpdesk';
import { int } from '@/lib/util';
import { PublicShell } from '@/components/public';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const a = await kbArticle(int((await params).id));
  return { title: (a ? a.title : 'Artikel') + ' | Basis Pengetahuan' };
}

export default async function KbArticlePage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await setupDone())) redirect('/setup');
  const a = await kbArticle(int((await params).id));
  if (!a) notFound();
  const [id, session] = await Promise.all([identity(), getSession()]);
  return (
    <PublicShell id={id} session={session} active="/kb">
      <div className="ip-pub-wrap ip-pub-page ip-pub-narrow">
        <a className="ip-pub-back" href="/kb"><i className="ri-arrow-left-line" aria-hidden="true" />Basis Pengetahuan</a>
        <article className="ip-pub-card ip-pub-article">
          <p className="ip-pub-kb-cat">{a.category ?? 'Umum'} · diperbarui {a.updated_at}</p>
          <h1 className="ip-pub-h1">{a.title}</h1>
          <div className="ip-pub-article-body">{a.body}</div>
        </article>
        <div className="ip-pub-card ip-pub-still">
          <span><strong>Masalah belum teratasi?</strong><span className="ip-pub-muted d-block">Kirim tiket, Tim IT akan membantu.</span></span>
          <a className="btn btn-primary" href={'/lapor' + (a.category_id ? '?kategori=' + a.category_id : '')}><i className="ri-add-circle-line me-1" aria-hidden="true" />Buat Tiket</a>
        </div>
      </div>
    </PublicShell>
  );
}
