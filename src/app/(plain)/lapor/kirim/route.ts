// Kiriman formulir tiket dari halaman publik /lapor. Tanpa sesi admin, jadi dicek: asal request, token formulir
// bertanda tangan, honeypot, dan batas kiriman per IP. Login Google sudah diatur = pelapor wajib masuk dulu;
// belum diatur = pelapor mengisi namanya sendiri.
import { clientIp, setFlash, setReopen } from '@/lib/auth';
import { csrfOk, formObject, sameOrigin, seeOther } from '@/lib/form';
import { TICKET_LIMITS, cleanMultiline, createTicket, rateAllowed, rateHit } from '@/lib/helpdesk';
import { formTokenOk, reportMode } from '@/lib/public';
import { logEvent } from '@/lib/log';
import { setupDone } from '@/lib/settings';
import { value } from '@/lib/db';
import { InventoryError, clean, cleanRequired, int, len, str } from '@/lib/util';

export const dynamic = 'force-dynamic';

const BACK = '/lapor';
const RATE_WINDOW = 15 * 60; // detik: tanpa login 5 tiket / IP, dengan login 10 tiket / akun
const KEEP = ['subject', 'description', 'category_id', 'level_id', 'location', 'requester_name', 'requester_contact'];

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
    if (!reporter) {
      name = cleanRequired(f.requester_name, TICKET_LIMITS.name, 'Nama pelapor');
      contact = clean(f.requester_contact, TICKET_LIMITS.contact);
    }
    const t = await createTicket({
      subject, description, category_id: categoryId, level_id: levelId, location,
      requester_id: reporter?.id ?? null, requester_name: reporter ? reporter.name : name, requester_contact: contact,
      source: reporter ? 'google' : 'web', created_by: reporter ? reporter.email : name + ' (formulir publik)',
    });
    await rateHit(rateKey, RATE_WINDOW);
    await logEvent('info', 'ticket', 'Tiket baru ' + t.code + ' dari ' + (reporter ? reporter.email : name + ' (tanpa login)') + ': ' + subject, '',
      { actor: reporter ? reporter.email : name });
    await setFlash('Tiket ' + t.code + ' terkirim. Tim IT akan menindaklanjutinya. Simpan tautan halaman ini untuk memantau statusnya.');
    return seeOther('/tiket/' + t.token);
  } catch (e) {
    if (e instanceof InventoryError) return fail(e.message);
    throw e;
  }
}
