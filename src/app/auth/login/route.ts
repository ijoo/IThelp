// Mulai login Google untuk panel admin (Tim IT didaftarkan di Pengaturan > Pengguna & Peran; email domain sekolah lain menjadi Pelapor).
import { googleReady, setFlash } from '@/lib/auth';
import { seeOther } from '@/lib/form';
import { googleAuthUrl, safeNext } from '@/lib/google';

export const dynamic = 'force-dynamic';

// ?next=/lapor: kembali ke halaman publik itu setelah login (hanya tujuan di safeNext()).
export async function GET(req: Request) {
  const next = safeNext(new URL(req.url).searchParams.get('next'));
  if (!(await googleReady())) {
    await setFlash('Login Google belum diatur oleh admin.', 'danger');
    return seeOther(next || '/admin/login');
  }
  return seeOther(await googleAuthUrl('login', next));
}
