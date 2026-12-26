// Basis Pengetahuan > Tulis artikel baru.
import { readReopen, requireStaff } from '@/lib/auth';
import { all } from '@/lib/db';
import { KbEditor } from '../editor';

export default async function KbNewPage() {
  const session = await requireStaff('/admin/kb');
  const [categories, reopen] = await Promise.all([
    all<{ id: number; name: string; active: boolean }>('SELECT id, name::text AS name, active FROM categories ORDER BY sort, name'),
    readReopen<{ modal: string; data: Record<string, string>; error: string | null }>(),
  ]);
  const keep = reopen?.modal === 'kb' && !reopen.data?.id ? reopen.data : null;
  return <KbEditor session={session} article={null} categories={categories} keep={keep} error={keep ? reopen?.error ?? null : null} />;
}
