// Google mengarahkan pengguna kembali ke sini setelah memilih akun.
// Email Tim IT (terdaftar di Pengaturan > Pengguna & Peran) masuk sebagai Tim IT. Email domain sekolah lainnya otomatis
// dibuatkan akun Pelapor. Domain lain sudah ditolak di googleCallback(). Akun yang dinonaktifkan tidak bisa masuk.
import { PIN_ACTOR, createSession, getSession, setFlash } from '@/lib/auth';
import { ROLES } from '@/lib/config';
import { driveConnect } from '@/lib/drive';
import { InventoryError } from '@/lib/util';
import { logEvent } from '@/lib/log';
import { exec, one } from '@/lib/db';
import { seeOther } from '@/lib/form';
import { GoogleAuthError, googleCallback } from '@/lib/google';
import { linkTicketsToUser } from '@/lib/my-tickets';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await googleCallback(new URL(req.url).searchParams);
    if (user.purpose === 'drive') {
      // Menghubungkan Google Drive untuk backup: hanya superadmin yang sedang login PIN.
      const session = await getSession();
      if (session?.kind !== 'pin') {
        await setFlash('Sesi berakhir. Masuk dengan PIN admin, lalu hubungkan Google Drive lagi.', 'danger');
        return seeOther('/admin/login');
      }
      try {
        await driveConnect(user.email, user.refreshToken);
        await logEvent('info', 'drive', 'Google Drive dihubungkan: ' + user.email, '', { actor: PIN_ACTOR });
        await setFlash('Google Drive terhubung: ' + user.email + '. Atur jadwal backup di bawah, atau klik "Backup ke Google Drive sekarang".');
      } catch (e) {
        if (!(e instanceof InventoryError)) throw e;
        await logEvent('error', 'drive', 'Gagal menghubungkan Google Drive: ' + e.message, '', { actor: PIN_ACTOR });
        await setFlash(e.message, 'danger');
      }
      return seeOther('/admin/backup');
    }
    let row = await one('SELECT id, email::text AS email, role, active FROM users WHERE email = ?', [user.email]);
    if (row && !row.active) {
      await logEvent('warning', 'login', 'Login Google ditolak: ' + user.email + ' dinonaktifkan', '', { actor: user.email });
      await setFlash('Akun ' + user.email + ' dinonaktifkan. Hubungi Tim IT.', 'danger');
      return seeOther('/admin/login');
    }
    if (!row) {
      row = await one("INSERT INTO users (email, name, role) VALUES (?, ?, 'requester') ON CONFLICT (email) DO UPDATE SET email = excluded.email RETURNING id, email::text AS email, role, active",
        [user.email, user.name ?? '']);
      await logEvent('info', 'login', 'Akun pelapor baru: ' + user.email, '', { actor: user.email });
    }
    const role = ROLES[row!.role === 'agent' ? 'agent' : 'requester'].label;
    // Tiket yang dicatat dengan email ini sebelum akunnya ada (Buat Tiket staf / formulir tanpa login) ikut ke Tiket Saya.
    if (row!.role === 'requester') {
      const linked = await linkTicketsToUser(row!.id, row!.email);
      if (linked) await logEvent('info', 'login', linked + ' tiket lama ditautkan ke akun ' + user.email, '', { actor: user.email });
    }
    await createSession('staff', row!.email);
    await exec('UPDATE users SET last_login_at = localtimestamp(0) WHERE id = ?', [row!.id]);
    await logEvent('info', 'login', 'Login Google (' + role + '): ' + user.email, '', { actor: user.email });
    await setFlash('Masuk sebagai ' + role + ': ' + user.email + '.');
    return seeOther(user.next || '/admin');
  } catch (e) {
    if (!(e instanceof GoogleAuthError)) throw e;
    await logEvent('warning', 'login', 'Login Google gagal: ' + e.message, '', { actor: '' });
    await setFlash(e.message, 'danger');
    if ((await getSession())?.kind === 'pin') return seeOther('/admin/backup'); // gagal saat menghubungkan Drive
  }
  return seeOther('/admin/login');
}
