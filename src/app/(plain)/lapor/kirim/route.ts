// Kiriman formulir tiket dari halaman publik /lapor. Tanpa sesi admin, jadi dicek: asal request, token formulir
// bertanda tangan, honeypot, dan batas kiriman per IP. Login Google sudah diatur = pelapor wajib masuk dulu;
// belum diatur = pelapor mengisi namanya sendiri.
import { clientIp, setFlash, setReopen } from '@/lib/auth';
import { csrfOk, formObject, sameOrigin, seeOther } from '@/lib/form';
import { TICKET_LIMITS, cleanMultiline, createTicket, rateAllowed, rateHit } from '@/lib/helpdesk';
import { formTokenOk, reportMode } from '@/lib/public';
import { logEvent } from '@/lib/log';
import { setupDone } from '@/lib/settings';
import { InventoryError, clean, cleanRequired, int, len, str, validEmail } from '@/lib/util';
import { mailReady, sendMail, teamRecipients, ticketNewTeamMail, ticketReceivedMail, type TeamMailData, type TicketMailData } from '@/lib/mail';
import { exec, value } from '@/lib/db';
import { after } from 'next/server';

export const dynamic = 'force-dynamic';

const BACK = '/lapor';
const RATE_WINDOW = 15 * 60; // detik: tanpa login 5 tiket / IP, dengan login 10 tiket / akun
const KEEP = ['subject', 'description', 'category_id', 'level_id', 'location', 'requester_name', 'requester_email', 'requester_contact'];

export async function POST(req: Request) {
  if (!(await setupDone())) return seeOther('/setup');
  const f = formObject(await req.formData());
  const keep = Object.fromEntries(KEEP.map((k) => [k, str(f[k]).slice(0, 4000)]));
  const fail = async (msg: string) => {
    await setFlash(msg, 'danger');
    await setReopen({ modal: 'lapor', data: keep, error: msg });
    return seeOther(BACK);
  };
  if (!sameOrigin(req) || !formTokenOk(f.form_token)) return fail('Formulir kedaluwarsa. Periksa isian Anda lalu kirim lagi.');
  if (str(f.website) !== '') return seeOther(BACK); // honeypot: kolom tersembunyi yang hanya diisi bot

  const { mode, session, reporter } = await reportMode();
  if (mode === 'google') {
    if (!session || !reporter) {
      await setReopen({ modal: 'lapor', data: keep, error: null });
      await setFlash('Masuk dengan akun Google sekolah dulu untuk mengirim tiket. Isian Anda tetap tersimpan.', 'warning');
      return seeOther(BACK);
    }
    if (!csrfOk(session, f.csrf)) return fail('Sesi formulir berakhir. Silakan kirim lagi.');
  }
  const ip = await clientIp();
  const rateKey = 'lapor:' + (reporter ? reporter.email : ip);
  if (!(await rateAllowed(rateKey, reporter ? 10 : 5, RATE_WINDOW))) {
    return fail('Terlalu banyak tiket dikirim dari perangkat ini. Coba lagi dalam 15 menit, atau hubungi Tim IT langsung.');
  }
  try {
    const subject = cleanRequired(f.subject, TICKET_LIMITS.subject, 'Judul masalah');
    const description = cleanMultiline(f.description, TICKET_LIMITS.description + 1);
    if (len(description) < 10) throw new InventoryError('Ceritakan masalahnya minimal 10 karakter, supaya Tim IT bisa membantu.');
    if (len(description) > TICKET_LIMITS.description) throw new InventoryError('Uraian masalah maksimal ' + TICKET_LIMITS.description + ' karakter.');
    const categoryId = int(f.category_id);
    if (!categoryId || !(await value('SELECT 1 FROM categories WHERE id = ? AND active', [categoryId]))) throw new InventoryError('Pilih kategori masalah.');
    const levelId = int(f.level_id) || null;
    if (levelId && !(await value('SELECT 1 FROM levels WHERE id = ?', [levelId]))) throw new InventoryError('Jenjang tidak dikenal.');
    const location = clean(f.location, TICKET_LIMITS.location);
    let name = '';
    let contact = '';
    let email = reporter ? reporter.email : '';
    if (!reporter) {
      name = cleanRequired(f.requester_name, TICKET_LIMITS.name, 'Nama pelapor');
      contact = clean(f.requester_contact, TICKET_LIMITS.contact);
      email = str(f.requester_email).trim().toLowerCase().slice(0, TICKET_LIMITS.email + 1);
      if (email && !validEmail(email)) throw new InventoryError('Alamat email tidak valid. Kosongkan bila tidak ingin menerima nomor tiket lewat email.');
    }
    const t = await createTicket({
      subject, description, category_id: categoryId, level_id: levelId, location,
      requester_id: reporter?.id ?? null, requester_name: reporter ? reporter.name : name, requester_contact: contact, requester_email: email,
      source: reporter ? 'google' : 'web', created_by: reporter ? reporter.email : name + ' (formulir publik)',
    });
    await rateHit(rateKey, RATE_WINDOW);
    await logEvent('info', 'ticket', 'Tiket baru ' + t.code + ' dari ' + (reporter ? reporter.email : name + ' (tanpa login)') + ': ' + subject, '',
      { actor: reporter ? reporter.email : name });
    // Email nomor tiket dikirim setelah respons (pelapor tidak menunggu server SMTP). Hasilnya dicatat di Log.
    const mailOn = email !== '' && (await mailReady());
    const team = await teamRecipients();
    if (mailOn || team.length) {
      const categoryName = (await value<string>('SELECT name::text FROM categories WHERE id = ?', [categoryId])) ?? '';
      const data = { code: t.code, token: t.token, subject, category: categoryName, name: reporter ? reporter.name : name, description };
      if (mailOn) after(() => sendTicketMail(t.id, email, data));
      if (team.length) {
        const levelName = levelId ? ((await value<string>('SELECT name::text FROM levels WHERE id = ?', [levelId])) ?? '') : '';
        const createdAt = new Date().toLocaleString('id-ID', { timeZone: process.env.TZ || 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' });
        const teamData: TeamMailData = { ...data, email, contact, location, level: levelName, source: reporter ? 'google' : 'web', createdAt };
        after(() => sendTeamMail(team, teamData));
      }
    }
    await setFlash('Tiket ' + t.code + ' terkirim. Tim IT akan menindaklanjutinya.'
      + (mailOn ? ' Nomor tiket juga dikirim ke ' + email + '.' : '') + ' Simpan tautan halaman ini untuk memantau statusnya.');
    return seeOther('/tiket/' + t.token);
  } catch (e) {
    if (e instanceof InventoryError) return fail(e.message);
    throw e;
  }
}

/** Kirim email nomor tiket; tidak pernah melempar (dipanggil lewat after()). Berhasil = mail_sent_at diisi. */
async function sendTicketMail(ticketId: number, to: string, data: TicketMailData): Promise<void> {
  try {
    await sendMail(await ticketReceivedMail(to, data));
    await exec('UPDATE tickets SET mail_sent_at = localtimestamp(0) WHERE id = ?', [ticketId]);
    await logEvent('info', 'email', 'Nomor tiket ' + data.code + ' dikirim ke ' + to, '', { actor: to });
  } catch (e) {
    await logEvent('error', 'email', 'Gagal mengirim nomor tiket ' + data.code + ' ke ' + to, String((e as Error)?.message ?? e), { actor: to });
  }
}

/** Pemberitahuan tiket baru ke Tim IT (satu email ke semua penerima); tidak pernah melempar. */
async function sendTeamMail(to: string[], data: TeamMailData): Promise<void> {
  const list = to.join(', ');
  try {
    await sendMail(await ticketNewTeamMail(to, data));
    await logEvent('info', 'email', 'Pemberitahuan tiket baru ' + data.code + ' dikirim ke Tim IT (' + to.length + ' penerima)', list);
  } catch (e) {
    await logEvent('error', 'email', 'Gagal mengirim pemberitahuan tiket baru ' + data.code + ' ke Tim IT', String((e as Error)?.message ?? e) + '\nPenerima: ' + list);
  }
}
