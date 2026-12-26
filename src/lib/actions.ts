// Kiriman form panel admin. Setiap handler mengembalikan alamat tujuan redirect.
// Handler menu helpdesk (tiket, master data, dst.) ditambahkan di sini saat menunya dikerjakan.
import { rmSync } from 'node:fs';
import { CATEGORY_ICONS, ROLES, TICKET_CHANNELS } from './config';
import { TICKET_LIMITS, cleanMultiline, createTicket } from './helpdesk';
import { kbSave } from './kb-admin';
import { myTicketAction, RATING_LABEL } from './my-tickets';
import { column, exec, one, value, type Row } from './db';
import { PIN_DENIED, createSession, setFlash, setReopen, pinMatches, pinSet, pinValidFormat, googleConfig, type Session } from './auth';
import { THEMES, settingSet } from './settings';
import { InventoryError, clean, int, own, str, validEmail } from './util';
import { backupPath, createBackup, formatBytes, restoreBackup, saveUpload } from './backup';
import { driveBackup, driveDisconnect, driveSaveSchedule, driveState, scheduleText } from './drive';
import { errorText, logClear, logEvent, logMarkSeen } from './log';
import { mailConfig, mailIncomplete, mailReady, mailSave, sendMail, statusMailReady, teamRecipients, testMail, replyRecipients, type ReplyMailData, type StatusMailData, type TeamMailData } from './mail';
import { sendReplyMail, sendStatusMail, sendTeamMail, sendTicketMail } from './notify';
import { TicketConflict, staffUserId, updateTicket, type TicketChange } from './tickets';
import { after } from 'next/server';
import { EMAIL_RE, SSL_ACTION_LABEL, cleanDomain, privateIpv4, sslRequest, validDomain, validIpv4, type SslAction } from './ssl'

export interface ActionCtx {
  path: string; // mis. /admin/users
  back: string; // path + query halaman (tujuan kembali)
  query: URLSearchParams;
  form: Row;
  file: File | null;
  session: Session;
}

type Handler = (c: ActionCtx) => Promise<string | void>;

async function guard(c: ActionCtx, fn: () => Promise<string | void>): Promise<string> {
  try {
    return (await fn()) ?? c.back;
  } catch (e) {
    if (e instanceof InventoryError) {
      await setFlash(e.message, 'danger');
      return c.back;
    }
    throw e;
  }
}
// ---------------------------------------------------------------- pengaturan

const handlers: Record<string, Handler> = {
  '/admin/identity': async (c) => {
    requirePin(c);
    if (c.form.section === 'ssl') return sslAction(c);
    const appName = clean(c.form.app_name, 60);
    const school = clean(c.form.school_name, 80);
    const location = clean(c.form.school_location, 60);
    if (!appName || !school) {
      await setFlash('Nama aplikasi dan nama sekolah wajib diisi.', 'danger');
      return '/admin/identity';
    }
    await settingSet('app_name', appName);
    await settingSet('school_name', school);
    await settingSet('school_location', location);
    if (own(THEMES, c.form.ui_theme)) await settingSet('ui_theme', c.form.ui_theme);
    await setFlash('Identitas disimpan.');
    return '/admin/identity';
  },

  // Pengguna & Peran: daftarkan email Tim IT, ubah peran, nonaktifkan/aktifkan. Pelapor dibuat otomatis saat login.
  '/admin/users': async (c) => {
    requirePin(c);
    const id = int(c.form.id);
    const action = str(c.form.action);
    try {
      if (action === 'toggle') {
        const u = await one<{ email: string; active: boolean }>('SELECT email::text AS email, active FROM users WHERE id = ?', [id]);
        if (!u) throw new InventoryError('Pengguna tidak ditemukan.');
        await exec('UPDATE users SET active = NOT active WHERE id = ?', [id]);
        if (u.active) await exec("DELETE FROM sessions WHERE kind = 'staff' AND email = ?", [u.email]);
        await logEvent('info', 'server', (u.active ? 'Pengguna dinonaktifkan: ' : 'Pengguna diaktifkan: ') + u.email);
        await setFlash(u.email + (u.active ? ' dinonaktifkan dan tidak bisa masuk.' : ' diaktifkan lagi.'));
      } else {
        const email = str(c.form.email).trim().toLowerCase();
        const name = clean(c.form.name, 80);
        const role = str(c.form.role) === 'requester' ? 'requester' : 'agent';
        if (!validEmail(email)) throw new InventoryError('Email tidak valid.');
        const { domains } = await googleConfig();
        if (domains.length && !domains.includes(email.split('@')[1])) throw new InventoryError('Harus email sekolah (@' + domains.join(', @') + ').');
        const other = await one('SELECT id FROM users WHERE email = ?', [email]);
        if (other && other.id !== id) throw new InventoryError(email + ' sudah terdaftar.');
        if (id) {
          const n = await exec('UPDATE users SET email = ?, name = ?, role = ? WHERE id = ?', [email, name, role, id]);
          if (!n) throw new InventoryError('Pengguna tidak ditemukan.');
        } else {
          await exec('INSERT INTO users (email, name, role) VALUES (?, ?, ?)', [email, name, role]);
        }
        await logEvent('info', 'server', 'Pengguna ' + email + ' disimpan sebagai ' + ROLES[role].label);
        await setFlash(email + ' disimpan sebagai ' + ROLES[role].label + '. Perubahan peran langsung berlaku.');
      }
    } catch (e) {
      if (!(e instanceof InventoryError)) throw e;
      if (action === 'toggle') await setFlash(e.message, 'danger');
      else await setReopen({ modal: '#user-modal', data: { id: id || '', email: str(c.form.email), name: str(c.form.name), role: str(c.form.role) }, error: e.message });
    }
    return '/admin/users';
  },

  // Pengaturan > Kategori: tambah/ubah (nama, ikon, urutan), aktif/nonaktif, hapus bila belum dipakai.
  // Minimal satu kategori aktif harus tersisa: formulir /lapor mewajibkan kategori.
  '/admin/categories': async (c) => {
    requirePin(c);
    const id = int(c.form.id);
    const back = '/admin/categories';
    const action = str(c.form.action);
    const activeOthers = async () => (await value<number>('SELECT count(*)::int FROM categories WHERE active AND id <> ?', [id])) ?? 0;
    if (action === 'toggle' || action === 'delete') {
      const cat = await one<{ name: string; active: boolean; used: number }>(
        `SELECT name::text AS name, active, (SELECT count(*)::int FROM tickets WHERE category_id = c.id) + (SELECT count(*)::int FROM kb_articles WHERE category_id = c.id) AS used
         FROM categories c WHERE id = ?`, [id]);
      if (!cat) throw new InventoryError('Kategori tidak ditemukan.');
      if (cat.active && !(await activeOthers())) {
        throw new InventoryError('Kategori ' + cat.name + ' adalah satu-satunya kategori aktif. Tambah atau aktifkan kategori lain dulu, karena pelapor wajib memilih kategori.');
      }
      if (action === 'delete') {
        if (cat.used) throw new InventoryError('Kategori ' + cat.name + ' sudah dipakai ' + cat.used + ' tiket/artikel, jadi tidak bisa dihapus. Nonaktifkan saja supaya tidak tampil di formulir.');
        await exec('DELETE FROM categories WHERE id = ?', [id]);
        await logEvent('info', 'server', 'Kategori ' + cat.name + ' dihapus');
        await setFlash('Kategori ' + cat.name + ' dihapus.');
      } else {
        await exec('UPDATE categories SET active = NOT active WHERE id = ?', [id]);
        await logEvent('info', 'server', 'Kategori ' + cat.name + (cat.active ? ' dinonaktifkan' : ' diaktifkan'));
        await setFlash(cat.active ? 'Kategori ' + cat.name + ' dinonaktifkan: tidak tampil lagi di formulir tiket. Tiket lama tetap memakai kategori ini.'
          : 'Kategori ' + cat.name + ' diaktifkan lagi dan tampil di formulir tiket.');
      }
      return back;
    }
    const name = clean(c.form.name, 41);
    const icon = str(c.form.icon);
    const sortRaw = str(c.form.sort).trim();
    try {
      if (!name) throw new InventoryError('Nama kategori wajib diisi.');
      if (name.length > 40) throw new InventoryError('Nama kategori paling banyak 40 karakter.');
      if (!CATEGORY_ICONS.some(([k]) => k === icon)) throw new InventoryError('Pilih ikon dari daftar.');
      if (sortRaw && !/^\d{1,3}$/.test(sortRaw)) throw new InventoryError('Urutan harus angka 0 sampai 999.');
      const other = await value<number>('SELECT id FROM categories WHERE name = ?', [name]);
      if (other && other !== id) throw new InventoryError('Kategori ' + name + ' sudah ada.');
      const sort = sortRaw ? Number(sortRaw) : ((await value<number>('SELECT COALESCE(max(sort), 0) + 1 FROM categories')) ?? 1);
      if (id) {
        const old = await value<string>('SELECT name::text FROM categories WHERE id = ?', [id]);
        if (!old) throw new InventoryError('Kategori tidak ditemukan.');
        await exec('UPDATE categories SET name = ?, icon = ?, sort = ? WHERE id = ?', [name, icon, sort, id]);
        await logEvent('info', 'server', 'Kategori ' + (old === name ? name : old + ' → ' + name) + ' diubah');
        await setFlash('Kategori ' + name + ' disimpan.');
      } else {
        await exec('INSERT INTO categories (name, icon, sort) VALUES (?, ?, ?)', [name, icon, sort]);
        await logEvent('info', 'server', 'Kategori ' + name + ' ditambahkan');
        await setFlash('Kategori ' + name + ' ditambahkan dan langsung tampil di formulir tiket.');
      }
    } catch (e) {
      if (!(e instanceof InventoryError)) throw e;
      await setReopen({ modal: '#category-modal', data: { id: id || '', name: str(c.form.name).slice(0, 60), icon, sort: sortRaw.slice(0, 5) }, error: e.message });
    }
    return back;
  },

  // Pengaturan > Jenjang: tambah, ubah (nama/urutan), hapus (hanya bila belum dipakai tiket/pengguna).
  '/admin/levels': async (c) => {
    requirePin(c);
    const id = int(c.form.id);
    const back = '/admin/levels';
    if (str(c.form.action) === 'delete') {
      const lv = await one<{ name: string; used: number }>(
        `SELECT name::text AS name, (SELECT count(*)::int FROM tickets WHERE level_id = l.id) + (SELECT count(*)::int FROM users WHERE level_id = l.id) AS used
         FROM levels l WHERE id = ?`, [id]);
      if (!lv) throw new InventoryError('Jenjang tidak ditemukan.');
      if (lv.used) throw new InventoryError('Jenjang ' + lv.name + ' sudah dipakai ' + lv.used + ' tiket/pengguna, jadi tidak bisa dihapus. Ganti namanya bila perlu.');
      await exec('DELETE FROM levels WHERE id = ?', [id]);
      await logEvent('info', 'server', 'Jenjang ' + lv.name + ' dihapus');
      await setFlash('Jenjang ' + lv.name + ' dihapus.');
      return back;
    }
    const name = clean(c.form.name, 41);
    const sortRaw = str(c.form.sort).trim();
    try {
      if (!name) throw new InventoryError('Nama jenjang wajib diisi.');
      if (name.length > 40) throw new InventoryError('Nama jenjang paling banyak 40 karakter.');
      if (sortRaw && !/^\d{1,3}$/.test(sortRaw)) throw new InventoryError('Urutan harus angka 0 sampai 999.');
      const other = await value<number>('SELECT id FROM levels WHERE name = ?', [name]);
      if (other && other !== id) throw new InventoryError('Jenjang ' + name + ' sudah ada.');
      const sort = sortRaw ? Number(sortRaw) : ((await value<number>('SELECT COALESCE(max(sort), 0) + 1 FROM levels')) ?? 1);
      if (id) {
        const old = await value<string>('SELECT name::text FROM levels WHERE id = ?', [id]);
        if (!old) throw new InventoryError('Jenjang tidak ditemukan.');
        await exec('UPDATE levels SET name = ?, sort = ? WHERE id = ?', [name, sort, id]);
        await logEvent('info', 'server', 'Jenjang ' + (old === name ? name : old + ' → ' + name) + ' diubah (urutan ' + sort + ')');
        await setFlash('Jenjang ' + name + ' disimpan.');
      } else {
        await exec('INSERT INTO levels (name, sort) VALUES (?, ?)', [name, sort]);
        await logEvent('info', 'server', 'Jenjang ' + name + ' ditambahkan');
        await setFlash('Jenjang ' + name + ' ditambahkan. Langsung muncul di formulir tiket.');
      }
    } catch (e) {
      if (!(e instanceof InventoryError)) throw e;
      await setReopen({ modal: '#level-modal', data: { id: id || '', name: str(c.form.name).slice(0, 60), sort: sortRaw.slice(0, 5) }, error: e.message });
    }
    return back;
  },

  '/admin/google': async (c) => {
    requirePin(c);
    const clientId = str(c.form.client_id).trim();
    const secret = str(c.form.client_secret).trim();
    const domains = [...new Set(str(c.form.domains).split(',').map((d) => d.trim().replace(/^@+/, '').toLowerCase()).filter(Boolean))];
    let error = '';
    if (clientId !== '' && !/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(clientId)) {
      error = 'Client ID tidak dikenali. Bentuknya seperti 1234567890-abc123.apps.googleusercontent.com';
    } else if (secret.length > 200) {
      error = 'Client Secret terlalu panjang.';
    } else if (!domains.length) {
      error = 'Isi minimal satu domain email sekolah.';
    } else {
      const bad = domains.find((d) => !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d));
      if (bad) error = 'Domain tidak valid: ' + bad;
    }
    if (error) {
      await setFlash(error, 'danger');
      await setReopen({ google: { client_id: clientId, domains: str(c.form.domains) } });
      return '/admin/google';
    }
    await settingSet('google_client_id', clientId);
    if (secret !== '') await settingSet('google_client_secret', secret); // kosong = secret lama dipakai
    await settingSet('google_domains', domains.join(','));
    await setFlash('Pengaturan login Google disimpan.');
    return '/admin/google';
  },

  // Tiket Saya (pelapor): balas Tim IT, buka lagi, konfirmasi selesai + penilaian. Hanya tiket milik akun yang login.
  '/admin/my-tickets': async (c) => {
    const id = int(c.form.id);
    const back = '/admin/my-tickets/' + id;
    if (c.session.role !== 'requester' || !c.session.email) throw new InventoryError('Menu Tiket Saya khusus pelapor.');
    let ch;
    try {
      ch = await myTicketAction(c.session.email, c.form);
    } catch (e) {
      if (!(e instanceof InventoryError)) throw e;
      await setReopen({ modal: 'my-ticket', data: { id, action: str(c.form.action).slice(0, 20), body: str(c.form.body).slice(0, 1500),
        rating: str(c.form.rating).slice(0, 1), rating_note: str(c.form.rating_note).slice(0, 500) }, error: e.message });
      await setFlash(e.message, 'danger');
      return back;
    }
    const what = { reply: 'membalas', reopen: 'membuka lagi', confirm: 'mengonfirmasi selesai', rate: 'menilai' }[ch.action];
    await logEvent('info', 'ticket', 'Pelapor ' + what + ' tiket ' + ch.code + (ch.rating ? ' (nilai ' + ch.rating + '/5)' : ''), '', { actor: c.session.email });
    const to = await replyRecipients(ch.assigneeEmail);
    if (to.length) {
      const data: ReplyMailData = { id: ch.id, code: ch.code, subject: ch.subject, name: ch.requesterName, email: ch.requesterEmail,
        action: ch.action, body: ch.body, rating: ch.rating, newStatus: ch.newStatus };
      after(() => sendReplyMail(to, data));
    }
    await setFlash({
      reply: ch.oldStatus !== ch.newStatus ? 'Balasan terkirim. Tiket kembali ditangani Tim IT.' : 'Pesan terkirim ke Tim IT.',
      reopen: 'Tiket dibuka lagi. Tim IT akan melanjutkan penanganannya.',
      confirm: 'Terima kasih! Tiket ditutup dengan penilaian "' + RATING_LABEL[ch.rating ?? 0] + '".',
      rate: 'Terima kasih atas penilaian Anda.',
    }[ch.action]);
    return back;
  },

  // Basis Pengetahuan: simpan (baru/ubah), terbitkan/sembunyikan, hapus artikel.
  '/admin/kb': async (c) => {
    const action = str(c.form.action);
    const id = int(c.form.id);
    if (action === 'toggle' || action === 'delete') {
      const a = await one<{ title: string; published: boolean }>('SELECT title, published FROM kb_articles WHERE id = ?', [id]);
      if (!a) throw new InventoryError('Artikel tidak ditemukan.');
      if (action === 'delete') {
        await exec('DELETE FROM kb_articles WHERE id = ?', [id]);
        await logEvent('info', 'kb', 'Artikel "' + a.title + '" dihapus');
        await setFlash('Artikel "' + a.title + '" dihapus.');
        return '/admin/kb';
      }
      if (!a.published && ((await value<number>('SELECT length(body) FROM kb_articles WHERE id = ?', [id])) ?? 0) < 20) {
        throw new InventoryError('Isi artikel "' + a.title + '" masih kosong/terlalu pendek. Lengkapi dulu sebelum diterbitkan.');
      }
      await exec('UPDATE kb_articles SET published = NOT published WHERE id = ?', [id]);
      await logEvent('info', 'kb', 'Artikel "' + a.title + '" ' + (a.published ? 'disembunyikan' : 'diterbitkan'));
      await setFlash(a.published ? 'Artikel "' + a.title + '" disembunyikan dari halaman publik (jadi draf).' : 'Artikel "' + a.title + '" diterbitkan di halaman publik.');
      return str(c.form.back) === 'edit' ? '/admin/kb/' + id : '/admin/kb' + (c.query.toString() ? '?' + c.query.toString() : '');
    }
    const by = c.session.kind === 'pin' ? 'Tim IT' : ((await value<string>("SELECT COALESCE(NULLIF(name, ''), email::text) FROM users WHERE email = ?", [c.session.email])) ?? c.session.email ?? 'Tim IT');
    try {
      const r = await kbSave(c.form, by);
      await logEvent('info', 'kb', 'Artikel "' + r.title + '" ' + (r.created ? 'dibuat' : 'diubah') + (r.published ? ' (terbit)' : ' (draf)'));
      await setFlash('Artikel disimpan' + (r.published ? ' dan tampil di halaman publik.' : ' sebagai draf (belum tampil di halaman publik).'));
      return '/admin/kb/' + r.id;
    } catch (e) {
      if (!(e instanceof InventoryError)) throw e;
      await setFlash(e.message, 'danger');
      await setReopen({ modal: 'kb', data: { id: id || '', title: str(c.form.title).slice(0, 200), category_id: str(c.form.category_id), published: c.form.published ? '1' : '' }, error: e.message });
      return id ? '/admin/kb/' + id : '/admin/kb/new';
    }
  },

  // Tim IT: status tersedia/cuti petugas, dan petugas bawaan per kategori (penugasan otomatis tiket dari formulir publik).
  '/admin/team': async (c) => {
    const back = '/admin/team';
    if (str(c.form.action) === 'available') {
      const id = int(c.form.id);
      const u = await one<{ name: string; available: boolean }>("SELECT COALESCE(NULLIF(name, ''), email::text) AS name, available FROM users WHERE id = ? AND role = 'agent'", [id]);
      if (!u) throw new InventoryError('Petugas tidak ditemukan.');
      await exec('UPDATE users SET available = NOT available WHERE id = ?', [id]);
      await logEvent('info', 'server', u.name + (u.available ? ' ditandai cuti / tidak tersedia' : ' ditandai tersedia lagi'));
      await setFlash(u.available ? u.name + ' ditandai cuti: tidak menerima penugasan otomatis.' : u.name + ' tersedia lagi untuk penugasan otomatis.');
      return back;
    }
    if (str(c.form.action) === 'rules') {
      const cats = await column<number>('SELECT id FROM categories WHERE active');
      const agents = new Set(await column<number>("SELECT id FROM users WHERE role = 'agent' AND active"));
      let changed = 0;
      for (const cid of cats) {
        const v = int(c.form['cat_' + cid]) || null;
        if (v && !agents.has(v)) throw new InventoryError('Petugas penugasan otomatis harus Tim IT yang aktif.');
        changed += await exec('UPDATE categories SET default_assignee_id = ? WHERE id = ? AND default_assignee_id IS DISTINCT FROM ?', [v, cid, v]);
      }
      if (changed) await logEvent('info', 'server', 'Penugasan otomatis per kategori diubah (' + changed + ' kategori)');
      await setFlash(changed ? 'Penugasan otomatis disimpan (' + changed + ' kategori berubah).' : 'Tidak ada yang diubah.');
      return back + '#aturan';
    }
    throw new InventoryError('Aksi tidak dikenal.');
  },

  // Tiket > Buat Tiket: Tim IT mencatat laporan atas nama pelapor (telepon, WhatsApp, datang langsung, ...).
  '/admin/new-ticket': async (c) => {
    const f = c.form;
    const keepKeys = ['requester_name', 'requester_email', 'requester_contact', 'channel', 'category_id', 'level_id', 'location', 'subject',
      'description', 'status', 'priority_id', 'assignee_id', 'send_mail', 'notify_team'];
    try {
      const name = clean(f.requester_name, TICKET_LIMITS.name + 1);
      if (!name) throw new InventoryError('Nama pelapor wajib diisi.');
      if (name.length > TICKET_LIMITS.name) throw new InventoryError('Nama pelapor maksimal ' + TICKET_LIMITS.name + ' karakter.');
      const email = str(f.requester_email).trim().toLowerCase().slice(0, TICKET_LIMITS.email + 1);
      if (email && !validEmail(email)) throw new InventoryError('Email pelapor tidak valid.');
      const contact = clean(f.requester_contact, TICKET_LIMITS.contact);
      const channel = own(TICKET_CHANNELS, str(f.channel)) ? str(f.channel) : '';
      if (!channel) throw new InventoryError('Pilih dari mana laporan diterima.');
      const subject = clean(f.subject, TICKET_LIMITS.subject + 1);
      if (!subject) throw new InventoryError('Judul masalah wajib diisi.');
      if (subject.length > TICKET_LIMITS.subject) throw new InventoryError('Judul maksimal ' + TICKET_LIMITS.subject + ' karakter.');
      const description = cleanMultiline(f.description, TICKET_LIMITS.description + 1);
      if (description.length > TICKET_LIMITS.description) throw new InventoryError('Uraian maksimal ' + TICKET_LIMITS.description + ' karakter.');
      const categoryId = int(f.category_id);
      if (!categoryId || !(await value('SELECT 1 FROM categories WHERE id = ? AND active', [categoryId]))) throw new InventoryError('Pilih kategori masalah.');
      const levelId = int(f.level_id) || null;
      if (levelId && !(await value('SELECT 1 FROM levels WHERE id = ?', [levelId]))) throw new InventoryError('Jenjang tidak dikenal.');
      const location = clean(f.location, TICKET_LIMITS.location);
      const status = (['new', 'in_progress', 'resolved'] as const).find((s) => s === str(f.status)) ?? 'new';
      const priorityId = int(f.priority_id) || null;
      if (priorityId && !(await value('SELECT 1 FROM priorities WHERE id = ?', [priorityId]))) throw new InventoryError('Prioritas tidak dikenal.');
      const assigneeId = int(f.assignee_id) || null;
      if (assigneeId && !(await value("SELECT 1 FROM users WHERE id = ? AND role = 'agent' AND active", [assigneeId]))) throw new InventoryError('Petugas harus pengguna Tim IT yang aktif.');
      if (status === 'in_progress' && !assigneeId) throw new InventoryError('Status Diproses: pilih petugas yang menangani.');
      // Email yang cocok dengan akun terdaftar → tiket ikut tercatat milik akun itu (muncul di Tiket Saya nanti).
      const user = email ? await one<{ id: number }>('SELECT id FROM users WHERE email = ?', [email]) : null;
      const by = c.session.kind === 'pin' ? 'Superadmin (PIN)' : c.session.email || 'Tim IT';
      const t = await createTicket({
        subject, description, category_id: categoryId, level_id: levelId, location, requester_id: user?.id ?? null, requester_name: name,
        requester_contact: contact, requester_email: email, source: 'staff', created_by: by, status, priority_id: priorityId, assignee_id: assigneeId, channel,
      });
      await logEvent('info', 'ticket', 'Tiket ' + t.code + ' dibuat Tim IT atas nama ' + name + ' (' + TICKET_CHANNELS[channel][2] + '): ' + subject);
      const notes: string[] = [];
      const categoryName = (await value<string>('SELECT name::text FROM categories WHERE id = ?', [categoryId])) ?? '';
      const data = { code: t.code, token: t.token, subject, category: categoryName, name, description };
      if (f.send_mail && email && (await mailReady())) {
        after(() => sendTicketMail(t.id, email, data));
        notes.push('nomor tiket dikirim ke ' + email);
      }
      if (f.notify_team) {
        const team = (await teamRecipients()).filter((e) => e !== c.session.email);
        if (team.length) {
          const levelName = levelId ? ((await value<string>('SELECT name::text FROM levels WHERE id = ?', [levelId])) ?? '') : '';
          const createdAt = new Date().toLocaleString('id-ID', { timeZone: process.env.TZ || 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' });
          const teamData: TeamMailData = { ...data, email, contact, location, level: levelName, source: 'staff', createdAt };
          after(() => sendTeamMail(team, teamData));
          notes.push('Tim IT diberi tahu');
        }
      }
      await setFlash('Tiket ' + t.code + ' dibuat atas nama ' + name + '.' + (notes.length ? ' ' + notes.join('; ').replace(/^./, (x) => x.toUpperCase()) + '.' : ''));
      return '/admin/tickets/' + t.id;
    } catch (e) {
      if (!(e instanceof InventoryError)) throw e;
      await setFlash(e.message, 'danger');
      await setReopen({ modal: 'new-ticket', data: Object.fromEntries(keepKeys.map((k) => [k, str(f[k]).slice(0, k === 'description' ? 1000 : 200)])), error: e.message });
      return '/admin/new-ticket';
    }
  },

  // Menu Tiket: tindak lanjut dari halaman detail (status, prioritas, petugas, pesan, catatan) atau "Ambil tiket".
  '/admin/tickets': async (c) => {
    const id = int(c.form.id);
    const back = '/admin/tickets/' + id;
    const form: Record<string, unknown> = { ...c.form };
    if (str(c.form.action) === 'take') {
      const me = await staffUserId(c.session);
      if (!me) throw new InventoryError('Hanya akun Tim IT yang bisa mengambil tiket.');
      const cur = await one<{ status: string; priority_id: number | null }>('SELECT status, priority_id FROM tickets WHERE id = ?', [id]);
      if (!cur) throw new InventoryError('Tiket tidak ditemukan.');
      Object.assign(form, { status: cur.status === 'new' ? 'in_progress' : cur.status, priority_id: cur.priority_id ?? '', assignee_id: me, note: '', internal: '', send_mail: '1' });
    }
    let ch: TicketChange;
    try {
      ch = await updateTicket(c.session, form);
    } catch (e) {
      if (!(e instanceof InventoryError)) throw e;
      // Isian tidak hilang: halaman detail mengisi ulang form dari cookie reopen (dipotong supaya muat di cookie).
      const keep = (k: string) => str(form[k]).slice(0, 1200);
      const fields = e instanceof TicketConflict ? {} : { status: keep('status'), priority_id: keep('priority_id'), assignee_id: keep('assignee_id') };
      await setReopen({ modal: 'ticket', data: { id, ...fields, note: keep('note'), internal: keep('internal'), send_mail: keep('send_mail') }, error: e.message });
      await setFlash(e.message, 'danger');
      return back;
    }
    await logEvent('info', 'ticket', 'Tiket ' + ch.code + ' diperbarui: ' + ch.changes.join(', '));
    let mailed = '';
    if (ch.statusChanged && form.send_mail && validEmail(ch.requesterEmail) && (await statusMailReady())) {
      const data: StatusMailData = { code: ch.code, token: ch.token, subject: ch.subject, name: ch.requesterName, status: ch.newStatus, note: ch.note, assignee: ch.assignee };
      // Balasan pelapor sampai ke petugas yang mengubah status (akun Tim IT); superadmin PIN memakai Reply-To pengaturan.
      const replyTo = c.session.kind === 'staff' && c.session.email && validEmail(c.session.email) ? c.session.email : undefined;
      const to = ch.requesterEmail;
      after(() => sendStatusMail(to, data, replyTo));
      mailed = ' Email pemberitahuan dikirim ke ' + to + '.';
    }
    await setFlash('Tiket ' + ch.code + ' disimpan (' + ch.changes.join(', ') + ').' + mailed);
    return back;
  },

  // Pengaturan > Email: simpan SMTP / SMTP2GO API, atau kirim email uji.
  '/admin/email': async (c) => {
    requirePin(c);
    const back = '/admin/email';
    try {
      if (str(c.form.action) === 'test') {
        const to = str(c.form.test_to).trim().toLowerCase();
        if (!validEmail(to)) throw new InventoryError('Isi alamat email tujuan uji yang valid.');
        const cfg = await mailConfig();
        const missing = mailIncomplete(cfg);
        if (missing) throw new InventoryError(missing + ' Simpan pengaturan dulu.');
        try {
          await sendMail(await testMail(to), cfg);
        } catch (e) {
          await logEvent('error', 'email', 'Email uji ke ' + to + ' gagal', e instanceof Error ? e.message : String(e));
          throw e;
        }
        await logEvent('info', 'email', 'Email uji terkirim ke ' + to);
        await setFlash('Email uji terkirim ke ' + to + '. Cek kotak masuk (dan folder Spam).' + (cfg.enabled ? '' : ' Pengiriman nomor tiket belum aktif: centang "Aktifkan email" lalu Simpan.'));
        return back + '#test';
      }
      await mailSave(c.form);
      const cfg = await mailConfig();
      await logEvent('info', 'email', 'Pengaturan email diubah (' + (cfg.enabled ? 'aktif' : 'nonaktif') + ', ' + cfg.provider + ')');
      await setFlash(cfg.enabled ? 'Pengaturan email disimpan dan aktif. Kirim email uji untuk memastikan.' : 'Pengaturan email disimpan (belum aktif).');
    } catch (e) {
      if (!(e instanceof InventoryError)) throw e;
      await setFlash(e.message, 'danger');
    }
    return back;
  },

  '/admin/pin': async (c) => {
    requirePin(c);
    const neu = str(c.form.new_pin);
    if (!(await pinMatches(str(c.form.old_pin)))) await setFlash('PIN lama salah.', 'danger');
    else if (!pinValidFormat(neu)) await setFlash('PIN baru harus 6 digit angka.', 'danger');
    else if (neu !== str(c.form.new_pin_confirm)) await setFlash('Konfirmasi PIN baru tidak sama.', 'danger');
    else {
      await pinSet(neu);
      await setFlash('PIN berhasil diganti.');
    }
    return '/admin/pin';
  },

  '/admin/backup': async (c) => {
    requirePin(c);
    const action = str(c.form.action);
    if (action === 'create') {
      const name = await createBackup().catch(async (e) => { await logEvent('error', 'backup', 'Backup manual gagal: ' + errorText(e)); throw e; });
      await logEvent('info', 'backup', 'Backup manual dibuat: ' + name);
      await setFlash('Backup dibuat: ' + name + '. Unduh dari daftar di bawah dan simpan di luar server.');
      return '/admin/backup';
    }
    if (action === 'drive_now') {
      const r = await driveBackup('manual');
      await setFlash('Backup terunggah ke Google Drive: ' + r.name + ' (' + formatBytes(r.size) + ')' + (r.removed ? '; ' + r.removed + ' backup lama di Drive dihapus' : '') + '.');
      return '/admin/backup';
    }
    if (action === 'drive_schedule') {
      await driveSaveSchedule(str(c.form.schedule), int(c.form.weekday), int(c.form.monthday), int(c.form.keep));
      const s = await driveState();
      await logEvent('info', 'drive', 'Jadwal backup Google Drive diubah: ' + scheduleText(s) + ', simpan ' + s.keep);
      await setFlash('Jadwal backup Google Drive: ' + scheduleText(s) + '. Disimpan ' + s.keep + ' backup terakhir di Drive.');
      return '/admin/backup';
    }
    if (action === 'drive_disconnect') {
      await driveDisconnect();
      await logEvent('info', 'drive', 'Google Drive diputuskan');
      await setFlash('Google Drive diputuskan. File backup yang sudah ada di Drive tidak dihapus.');
      return '/admin/backup';
    }
    if (action !== 'restore') return '/admin/backup';
    if (str(c.form.confirm).trim() !== 'PULIHKAN') {
      await setFlash('Ketik PULIHKAN (huruf besar) untuk mengonfirmasi.', 'danger');
      return '/admin/backup';
    }
    let file: string | null = null;
    let tmp: string | null = null;
    let label = '';
    if (c.file && c.file.size > 0) {
      tmp = file = await saveUpload(c.file);
      label = c.file.name;
    } else if (str(c.form.backup)) {
      file = backupPath(str(c.form.backup));
      label = str(c.form.backup);
    }
    if (!file) throw new InventoryError('Pilih file backup dari komputer atau dari daftar backup di server.');
    let before: string;
    try {
      before = await restoreBackup(file);
    } catch (e) {
      await logEvent('error', 'restore', 'Restore dari ' + label + ' gagal: ' + errorText(e));
      throw e;
    } finally {
      if (tmp) rmSync(tmp, { force: true });
    }
    // Tabel sesi ikut diganti isi backup: buat sesi baru untuk admin yang sedang memulihkan.
    await createSession('pin');
    await logEvent('warning', 'restore', 'Database dipulihkan dari ' + label + ' (semua data diganti isi backup)', 'Kondisi sebelum restore: ' + before);
    await setFlash('Database dipulihkan dari ' + label + '. Kondisi sebelum restore disimpan sebagai ' + before + '.');
    return '/admin/backup';
  },
  '/admin/logs': async (c) => {
    requirePin(c);
    const action = str(c.form.action);
    if (action === 'seen') {
      await logMarkSeen();
      await setFlash('Log ditandai sudah dibaca. Peringatan di Dashboard muncul lagi hanya bila ada error baru.');
      return str(c.form.back) === '/admin' ? '/admin' : '/admin/logs';
    }
    if (action === 'clear') {
      const n = await logClear();
      await logMarkSeen();
      await logEvent('info', 'server', 'Log dikosongkan (' + n + ' catatan dihapus)');
      await setFlash('Log dikosongkan (' + n + ' catatan dihapus).');
      return '/admin/logs';
    }
    throw new InventoryError('Aksi tidak dikenal.');
  },
};

async function sslAction(c: ActionCtx): Promise<string> {
  const back = '/admin/identity#ssl';
  const action = str(c.form.action) as SslAction;
  if (!own(SSL_ACTION_LABEL, action) || action === ('invalid' as SslAction)) {
    await setFlash('Aksi tidak dikenal.', 'danger');
    return back;
  }
  const data: Record<string, unknown> = {};
  if (action === 'apply') {
    const domain = cleanDomain(str(c.form.domain));
    const ip = str(c.form.ip).trim();
    const email = str(c.form.email).trim();
    const proxy = c.form.ssl === 'proxy';
    const ssl = c.form.ssl === '1';
    const primary = str(c.form.primary) === 'ip' ? 'ip' : 'domain';
    const err = (m: string) => { throw new InventoryError(m); };
    try {
      if (!domain && !ip) err('Isi domain atau alamat IP.');
      if (domain && !validDomain(domain)) err('Domain tidak valid, contoh: it.sekolah.sch.id');
      if (ip && !validIpv4(ip)) err('Alamat IP tidak valid (IPv4), contoh: 203.0.113.10');
      if (ip && ssl && privateIpv4(ip)) err(`${ip} adalah IP privat; Let's Encrypt hanya memberi sertifikat untuk IP publik.`);
      if (email && (email.length > 120 || !EMAIL_RE.test(email))) err('Email tidak valid.');
      if (proxy && !domain) err('Mode reverse proxy butuh domain (domain yang diteruskan aaPanel / Cloudflare ke server ini).');
    } catch (e) {
      await setFlash(errorText(e), 'danger');
      return back;
    }
    const hosts = proxy ? [domain, ip] : primary === 'ip' ? [ip, domain] : [domain, ip];
    data.hosts = hosts.filter(Boolean);
    data.email = email;
    data.ssl = proxy ? 'proxy' : ssl;
    await settingSet('ssl_domain', domain);
    await settingSet('ssl_ip', ip);
    await settingSet('ssl_email', email);
    await settingSet('ssl_primary', primary);
    await settingSet('ssl_enabled', proxy ? 'proxy' : ssl ? '1' : '0');
  }
  try {
    sslRequest(action, data);
  } catch (e) {
    await setFlash(errorText(e), 'danger');
    return back;
  }
  await logEvent('info', 'ssl', 'Permintaan dikirim: ' + SSL_ACTION_LABEL[action]
    + (action === 'apply' ? ` (${(data.hosts as string[]).join(', ')}${data.ssl === 'proxy' ? ', HTTPS lewat reverse proxy' : data.ssl ? ', HTTPS' : ', tanpa HTTPS'})` : ''));
  await setFlash(action === 'apply'
    ? 'Permintaan dikirim. Proses berjalan di server (bisa 1–2 menit); halaman ini memuat ulang sendiri.'
    : 'Permintaan dikirim.');
  return back;
}

function requirePin(c: ActionCtx): void {
  if (c.session.kind !== 'pin') throw new InventoryError(PIN_DENIED);
}

// ---------------------------------------------------------------- dispatcher

export async function runAction(c: ActionCtx): Promise<string> {
  const fixed = handlers[c.path];
  if (!fixed) throw new InventoryError('Halaman tidak dikenal.');
  return (await fixed(c)) ?? c.back;
}

export { guard };
