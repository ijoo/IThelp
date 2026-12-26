// Basis Pengetahuan > Ubah artikel.
import { notFound } from 'next/navigation';
import { readReopen, requireStaff } from '@/lib/auth';
import { all } from '@/lib/db';
import { kbAdminArticle } from '@/lib/kb-admin';
import { int } from '@/lib/util';
import { KbEditor } from '../editor';

export default async function KbEditPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff('/admin/kb');
  const a = await kbAdminArticle(int((await params).id));
  if (!a) notFound();
  const [categories, reopen] = await Promise.all([
    all<{ id: number; name: string; active: boolean }>('SELECT id, name::text AS name, active FROM categories ORDER BY sort, name'),
    readReopen<{ modal: string; data: Record<string, string>; error: string | null }>(),
  ]);
  const keep = reopen?.modal === 'kb' && int(reopen.data?.id) === a.id ? reopen.data : null;
  return <KbEditor session={session} article={a} categories={categories} keep={keep} error={keep ? reopen?.error ?? null : null} />;
}
