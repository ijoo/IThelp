// Mulai login Google untuk panel admin (Tim IT didaftarkan di Pengaturan > Pengguna & Peran; email domain sekolah lain menjadi Pelapor).
import { googleReady, setFlash } from '@/lib/auth';
import { seeOther } from '@/lib/form';
import { googleAuthUrl } from '@/lib/google';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await googleReady())) {
    await setFlash('Login Google belum diatur oleh admin.', 'danger');
    return seeOther('/admin/login');
  }
  return seeOther(await googleAuthUrl());
}
