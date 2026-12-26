// Tujuan pengalihan requireStaff() saat halaman tidak boleh dibuka peran ini: pasang pesan, lalu ke halaman awal.
// (Halaman/Server Component tidak bisa menyetel cookie, route handler bisa.) Tujuan tetap, bukan dari query.
import { PIN_DENIED, REQUESTER_DENIED, getSession, setFlash } from '@/lib/auth';
import { seeOther } from '@/lib/form';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return seeOther('/admin/login');
  const requester = session.role === 'requester';
  if (requester || new URL(req.url).searchParams.get('why') === 'pin') await setFlash(requester ? REQUESTER_DENIED : PIN_DENIED, 'danger');
  return seeOther('/admin');
}
