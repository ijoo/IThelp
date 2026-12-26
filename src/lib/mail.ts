// Email keluar (Pengaturan > Email): SMTP dengan pilihan penyedia siap pakai, atau SMTP2GO lewat API HTTPS
// (untuk VPS yang memblokir port SMTP). Dipakai untuk mengirim nomor tiket ke pelapor.
import nodemailer from 'nodemailer';
import { appUrl } from './auth';
import { column } from './db';
import { TICKET_STATUS } from './config';
import { settings, settingSet, identity } from './settings';
import { InventoryError, validEmail } from './util';

export type Security = 'starttls' | 'ssl' | 'none';
export type Preset = { label: string; transport: 'smtp' | 'api'; host?: string; port?: number; security?: Security; user?: string; note: string };

/** Penyedia siap pakai: memilih salah satu mengisi host/port/keamanan; semua tetap bisa diubah. */
export const MAIL_PRESETS: Record<string, Preset> = {
  smtp2go: { label: 'SMTP2GO (SMTP)', transport: 'smtp', host: 'mail.smtp2go.com', port: 587, security: 'starttls',
    note: 'Buat SMTP User di dashboard SMTP2GO (Sending > SMTP Users), lalu verifikasi domain/alamat pengirim di Sending > Verified Senders. Port lain: 2525, 8025, 80 (STARTTLS) atau 465 (SSL).' },
  smtp2go_api: { label: 'SMTP2GO (API HTTPS)', transport: 'api',
    note: 'Lewat HTTPS (port 443), cocok bila VPS memblokir port SMTP. Buat API Key di dashboard SMTP2GO (Sending > API Keys) dengan izin kirim email. Alamat pengirim harus terverifikasi.' },
  gmail: { label: 'Gmail / Google Workspace', transport: 'smtp', host: 'smtp.gmail.com', port: 587, security: 'starttls',
    note: 'Username = alamat Gmail. Password = App Password (aktifkan Verifikasi 2 Langkah, lalu buat di myaccount.google.com/apppasswords), bukan password biasa. Batas ±500 email/hari (Gmail) atau ±2.000 (Workspace).' },
  office365: { label: 'Microsoft 365 / Outlook', transport: 'smtp', host: 'smtp.office365.com', port: 587, security: 'starttls',
    note: 'Username = alamat email. Admin Microsoft 365 harus mengaktifkan "Authenticated SMTP" untuk kotak surat ini.' },
  brevo: { label: 'Brevo (Sendinblue)', transport: 'smtp', host: 'smtp-relay.brevo.com', port: 587, security: 'starttls',
    note: 'Username dan SMTP key ada di Brevo > SMTP & API > SMTP.' },
  mailgun: { label: 'Mailgun', transport: 'smtp', host: 'smtp.mailgun.org', port: 587, security: 'starttls',
    note: 'Gunakan kredensial SMTP domain (Sending > Domain settings > SMTP credentials). Wilayah EU: smtp.eu.mailgun.org.' },
  sendgrid: { label: 'SendGrid', transport: 'smtp', host: 'smtp.sendgrid.net', port: 587, security: 'starttls', user: 'apikey',
    note: 'Username selalu "apikey", password = API Key SendGrid.' },
  ses: { label: 'Amazon SES', transport: 'smtp', host: 'email-smtp.ap-southeast-1.amazonaws.com', port: 587, security: 'starttls',
    note: 'Ganti wilayah di host sesuai akun SES (contoh: ap-southeast-1 = Singapura). Gunakan SMTP credentials SES, bukan access key IAM biasa.' },
  zoho: { label: 'Zoho Mail', transport: 'smtp', host: 'smtp.zoho.com', port: 465, security: 'ssl',
    note: 'Username = alamat email Zoho; pakai App Password bila 2FA aktif. Pusat data India/EU: smtp.zoho.in / smtp.zoho.eu.' },
  custom: { label: 'SMTP lain', transport: 'smtp', note: 'Isi host, port, dan keamanan sesuai server email Anda.' },
};

export const SECURITY_LABEL: Record<Security, string> = {
  starttls: 'STARTTLS (umumnya port 587)',
  ssl: 'SSL/TLS langsung (umumnya port 465)',
  none: 'Tanpa enkripsi (tidak disarankan)',
};

export type MailConfig = {
  enabled: boolean; provider: string; host: string; port: number; security: Security; user: string; pass: string; apiKey: string;
  fromEmail: string; fromName: string; replyTo: string; notifyTicket: boolean;
  notifyTeam: boolean; teamExtra: string[]; notifyStatus: boolean;
};

export const TEAM_EXTRA_MAX = 10;

const KEYS = ['mail_enabled', 'mail_provider', 'mail_host', 'mail_port', 'mail_security', 'mail_user', 'mail_pass', 'mail_api_key',
  'mail_from_email', 'mail_from_name', 'mail_reply_to', 'mail_notify_ticket', 'mail_notify_team', 'mail_team_extra', 'mail_notify_status'];

export async function mailConfig(): Promise<MailConfig> {
  const s = await settings(KEYS);
  const security = (['starttls', 'ssl', 'none'] as const).find((x) => x === s.mail_security) ?? 'starttls';
  return {
    enabled: s.mail_enabled === '1',
    provider: s.mail_provider && s.mail_provider in MAIL_PRESETS ? s.mail_provider : 'smtp2go',
    host: s.mail_host ?? '', port: Number(s.mail_port) || 587, security,
    user: s.mail_user ?? '', pass: s.mail_pass ?? '', apiKey: s.mail_api_key ?? '',
    fromEmail: s.mail_from_email ?? '', fromName: s.mail_from_name ?? '', replyTo: s.mail_reply_to ?? '',
    notifyTicket: s.mail_notify_ticket !== '0',
    notifyTeam: s.mail_notify_team !== '0',
    teamExtra: splitEmails(s.mail_team_extra ?? ''),
    notifyStatus: s.mail_notify_status !== '0',
  };
}

export function isApi(c: Pick<MailConfig, 'provider'>): boolean {
  return MAIL_PRESETS[c.provider]?.transport === 'api';
}

/** Kenapa konfigurasi belum bisa dipakai (null = lengkap). */
export function mailIncomplete(c: MailConfig): string | null {
  if (!validEmail(c.fromEmail)) return 'Alamat email pengirim belum diisi atau tidak valid.';
  if (isApi(c)) return c.apiKey ? null : 'API Key SMTP2GO belum diisi.';
  if (!c.host) return 'Host SMTP belum diisi.';
  if (!(c.port > 0 && c.port < 65536)) return 'Port SMTP tidak valid.';
  return null;
}

/** Daftar email dari teks (dipisah koma, titik koma, spasi, atau baris baru); huruf kecil, tanpa duplikat. */
export function splitEmails(s: string): string[] {
  return [...new Set(s.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))];
}

/** Siap kirim nomor tiket ke pelapor: aktif, lengkap, dan pengiriman nomor tiket tidak dimatikan. */
export async function mailReady(): Promise<boolean> {
  const c = await mailConfig();
  return c.enabled && c.notifyTicket && mailIncomplete(c) === null;
}

/** Siap kirim email perubahan status ke pelapor. */
export async function statusMailReady(c?: MailConfig): Promise<boolean> {
  const cfg = c ?? (await mailConfig());
  return cfg.enabled && cfg.notifyStatus && mailIncomplete(cfg) === null;
}

/** Penerima pemberitahuan tiket baru: email semua Tim IT aktif + alamat tambahan. Kosong = tidak dikirim. */
export async function teamRecipients(c?: MailConfig): Promise<string[]> {
  const cfg = c ?? (await mailConfig());
  if (!cfg.enabled || !cfg.notifyTeam || mailIncomplete(cfg)) return [];
  const agents = await column<string>("SELECT email::text FROM users WHERE role = 'agent' AND active ORDER BY email");
  return [...new Set([...agents.map((e) => e.toLowerCase()), ...cfg.teamExtra])].filter(validEmail).slice(0, 50);
}

export async function mailSave(form: Record<string, unknown>): Promise<void> {
  const str = (k: string, max = 200) => String(form[k] ?? '').trim().slice(0, max);
  const provider = str('provider') in MAIL_PRESETS ? str('provider') : 'custom';
  const security = (['starttls', 'ssl', 'none'] as const).find((x) => x === str('security')) ?? 'starttls';
  const port = Number(str('port')) || 0;
  const fromEmail = str('from_email', 120).toLowerCase();
  const replyTo = str('reply_to', 120).toLowerCase();
  if (fromEmail && !validEmail(fromEmail)) throw new InventoryError('Alamat email pengirim tidak valid.');
  const extra = splitEmails(String(form.team_extra ?? '').slice(0, 2000));
  const badExtra = extra.find((e) => !validEmail(e));
  if (badExtra) throw new InventoryError('Alamat tambahan Tim IT tidak valid: ' + badExtra);
  if (extra.length > TEAM_EXTRA_MAX) throw new InventoryError('Alamat tambahan Tim IT paling banyak ' + TEAM_EXTRA_MAX + '.');
  if (replyTo && !validEmail(replyTo)) throw new InventoryError('Alamat balasan (Reply-To) tidak valid.');
  if (MAIL_PRESETS[provider].transport === 'smtp' && str('host') && !/^[a-z0-9.-]+$/i.test(str('host'))) throw new InventoryError('Host SMTP tidak valid.');
  if (MAIL_PRESETS[provider].transport === 'smtp' && str('port') && !(port > 0 && port < 65536)) throw new InventoryError('Port SMTP harus 1 sampai 65535.');
  const values: Record<string, string> = {
    mail_enabled: form.enabled ? '1' : '0',
    mail_notify_ticket: form.notify_ticket ? '1' : '0',
    mail_notify_team: form.notify_team ? '1' : '0',
    mail_notify_status: form.notify_status ? '1' : '0',
    mail_provider: provider,
    mail_host: str('host', 120).toLowerCase(),
    mail_port: port ? String(port) : '',
    mail_security: security,
    mail_user: str('user', 200),
    mail_from_email: fromEmail,
    mail_from_name: str('from_name', 80),
    mail_reply_to: replyTo,
    mail_team_extra: extra.join(', '),
  };
  // Rahasia tidak pernah ditampilkan lagi: kosong = tetap yang lama; centang "hapus" = kosongkan.
  if (str('pass', 500)) values.mail_pass = str('pass', 500);
  if (form.clear_pass) values.mail_pass = '';
  if (str('api_key', 500)) values.mail_api_key = str('api_key', 500);
  if (form.clear_api_key) values.mail_api_key = '';
  for (const [k, v] of Object.entries(values)) await settingSet(k, v);
  const c = await mailConfig();
  if (c.enabled && mailIncomplete(c)) throw new InventoryError('Pengaturan disimpan, tetapi email belum bisa dikirim: ' + mailIncomplete(c));
}

/** to: satu atau beberapa alamat; replyTo menggantikan Reply-To dari pengaturan (mis. email pelapor untuk email Tim IT). */
export type Mail = { to: string | string[]; subject: string; text: string; html: string; replyTo?: string };

function fromHeader(c: MailConfig, appName: string): string {
  const name = (c.fromName || appName).replace(/["\r\n]/g, '');
  return `"${name}" <${c.fromEmail}>`;
}

/** Kirim satu email dengan konfigurasi tersimpan (atau c). Melempar InventoryError berisi penyebab yang bisa dibaca. */
export async function sendMail(m: Mail, c?: MailConfig): Promise<void> {
  const cfg = c ?? (await mailConfig());
  const missing = mailIncomplete(cfg);
  if (missing) throw new InventoryError(missing);
  const to = Array.isArray(m.to) ? m.to : [m.to];
  const bad = to.find((x) => !validEmail(x));
  if (!to.length || bad) throw new InventoryError('Alamat tujuan tidak valid: ' + (bad ?? '(kosong)'));
  const replyTo = m.replyTo && validEmail(m.replyTo) ? m.replyTo : cfg.replyTo;
  const { appName } = await identity();
  if (isApi(cfg)) return sendSmtp2goApi(cfg, { ...m, to, replyTo }, appName);
  const transport = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.security === 'ssl',
    requireTLS: cfg.security === 'starttls',
    ignoreTLS: cfg.security === 'none',
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000,
  });
  try {
    await transport.sendMail({
      from: fromHeader(cfg, appName), to, replyTo: replyTo || undefined, subject: m.subject, text: m.text, html: m.html,
    });
  } catch (e) {
    throw new InventoryError(smtpError(e));
  } finally {
    transport.close();
  }
}

/** Pesan galat SMTP yang bisa dipahami admin (penyebab umum dulu, lalu pesan asli). */
export function smtpError(e: unknown): string {
  const err = e as { code?: string; responseCode?: number; message?: string };
  const raw = String(err?.message ?? e).slice(0, 300);
  if (err?.code === 'EAUTH' || err?.responseCode === 535) return 'Login SMTP ditolak: periksa username dan password (Gmail/Zoho: pakai App Password). ' + raw;
  if (err?.code === 'ETIMEDOUT' || err?.code === 'ECONNREFUSED' || err?.code === 'ESOCKET' || err?.code === 'ECONNECTION') {
    return 'Tidak bisa terhubung ke server SMTP: periksa host/port, atau port diblokir penyedia VPS (coba port lain, atau SMTP2GO API). ' + raw;
  }
  if (err?.code === 'EDNS' || /ENOTFOUND|EAI_AGAIN/.test(raw)) return 'Host SMTP tidak ditemukan: periksa penulisan host. ' + raw;
  if (/wrong version number|ssl3_get_record|tls/i.test(raw)) return 'Keamanan tidak cocok dengan port: 465 = SSL/TLS langsung, 587/2525 = STARTTLS. ' + raw;
  if (err?.responseCode && err.responseCode >= 500) return 'Server SMTP menolak email (mis. alamat pengirim belum diverifikasi): ' + raw;
  return 'Gagal mengirim email: ' + raw;
}

async function sendSmtp2goApi(c: MailConfig, m: Mail, appName: string): Promise<void> {
  const url = process.env.SMTP2GO_API_URL || 'https://api.smtp2go.com/v3/email/send';
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Smtp2go-Api-Key': c.apiKey },
      body: JSON.stringify({
        sender: fromHeader(c, appName), to: Array.isArray(m.to) ? m.to : [m.to], subject: m.subject, text_body: m.text, html_body: m.html,
        ...(m.replyTo ? { custom_headers: [{ header: 'Reply-To', value: m.replyTo }] } : {}),
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    throw new InventoryError('Tidak bisa terhubung ke API SMTP2GO: ' + String((e as Error)?.message ?? e).slice(0, 200));
  }
  const json = (await res.json().catch(() => ({}))) as { data?: { succeeded?: number; failed?: number; error?: string; error_code?: string; failures?: unknown[] } };
  if (!res.ok || !json.data?.succeeded) {
    const why = json.data?.error || (json.data?.failures?.length ? JSON.stringify(json.data.failures).slice(0, 200) : 'HTTP ' + res.status);
    if (res.status === 401 || /api.?key/i.test(why)) throw new InventoryError('API Key SMTP2GO ditolak: ' + why);
    throw new InventoryError('SMTP2GO menolak email (mis. alamat pengirim belum diverifikasi): ' + why);
  }
}

// ---------------------------------------------------------------- isi email

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

/** Satu baris header email: tanpa baris baru (cegah header injection) dan tidak terlalu panjang. */
function oneLine(s: string, max = 150): string {
  return Array.from(s.replace(/[\r\n]+/g, ' ')).slice(0, max).join('');
}

export type TicketMailData = { code: string; token: string; subject: string; category: string; name: string; description: string };

export async function ticketReceivedMail(to: string, t: TicketMailData): Promise<Mail> {
  const id = await identity();
  const link = appUrl() + '/tiket/' + t.token;
  const subject = oneLine(`[${t.code}] Tiket diterima: ${t.subject}`);
  const text = [
    `Halo ${t.name || 'Bapak/Ibu'},`,
    '',
    `Tiket Anda sudah diterima Tim IT ${id.school}.`,
    '',
    `Nomor tiket : ${t.code}`,
    `Judul       : ${t.subject}`,
    `Kategori    : ${t.category || '-'}`,
    '',
    'Pantau status tiket di:',
    link,
    '',
    'Simpan email ini. Sebutkan nomor tiket bila menghubungi Tim IT.',
    'Tautan di atas bersifat pribadi; jangan dibagikan.',
    '',
    `${id.appName} · ${id.school}`,
    '(Email otomatis, mohon tidak membalas bila tidak perlu.)',
  ].join('\n');
  const row = (k: string, v: string) => `<tr><td style="padding:6px 0;color:#5E6B7E;width:110px;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;color:#102245;font-weight:600">${esc(v)}</td></tr>`;
  const html = `<!doctype html><html lang="id"><body style="margin:0;background:#F5F7FB;font-family:Arial,Helvetica,sans-serif;color:#1F2A3D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F7FB;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #E1E7EF;border-radius:14px;overflow:hidden">
<tr><td style="background:#034EA2;color:#ffffff;padding:18px 24px;font-size:18px;font-weight:700">${esc(id.appName)}<div style="font-size:13px;font-weight:400;opacity:.85">${esc(id.school)}</div></td></tr>
<tr><td style="padding:24px">
<p style="margin:0 0 12px">Halo ${esc(t.name || 'Bapak/Ibu')},</p>
<p style="margin:0 0 18px">Tiket Anda sudah diterima Tim IT. Kami akan menindaklanjutinya.</p>
<div style="margin:0 0 18px;padding:14px 16px;background:#F0F4FA;border-radius:10px;text-align:center">
<div style="font-size:12px;color:#5E6B7E;letter-spacing:.06em;text-transform:uppercase">Nomor tiket</div>
<div style="font-size:26px;font-weight:700;color:#034EA2;letter-spacing:.04em">${esc(t.code)}</div></div>
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px;margin:0 0 18px">${row('Judul', t.subject)}${row('Kategori', t.category || '-')}</table>
<p style="margin:0 0 22px;text-align:center"><a href="${esc(link)}" style="display:inline-block;background:#034EA2;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600">Lihat status tiket</a></p>
<p style="margin:0;font-size:13px;color:#5E6B7E">Simpan email ini dan sebutkan nomor tiket bila menghubungi Tim IT. Tautan status bersifat pribadi, jangan dibagikan.</p>
</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #E1E7EF;font-size:12px;color:#5E6B7E">Email otomatis dari ${esc(id.appName)} · ${esc(id.school)}</td></tr>
</table></td></tr></table></body></html>`;
  return { to, subject, text, html };
}

export async function testMail(to: string): Promise<Mail> {
  const id = await identity();
  const subject = oneLine(`Email uji ${id.appName}`);
  const text = `Email uji dari ${id.appName} (${id.school}).\n\nBila email ini sampai, pengaturan email sudah benar dan nomor tiket bisa dikirim ke pelapor.\n\nWaktu kirim: ${new Date().toLocaleString('id-ID', { timeZone: process.env.TZ || 'Asia/Jakarta' })}`;
  const html = `<!doctype html><html lang="id"><body style="font-family:Arial,Helvetica,sans-serif;color:#1F2A3D"><p><strong>Email uji dari ${esc(id.appName)}</strong> (${esc(id.school)}).</p><p>Bila email ini sampai, pengaturan email sudah benar dan nomor tiket bisa dikirim ke pelapor.</p></body></html>`;
  return { to, subject, text, html };
}

export type TeamMailData = TicketMailData & {
  email: string; contact: string; location: string; level: string; source: 'web' | 'google' | 'staff'; createdAt: string;
};

/** Pemberitahuan tiket baru untuk Tim IT. Reply-To = email pelapor (bila ada), jadi Tim IT bisa membalas langsung. */
export async function ticketNewTeamMail(to: string[], t: TeamMailData): Promise<Mail> {
  const id = await identity();
  const dashboard = appUrl() + '/admin';
  const status = appUrl() + '/tiket/' + t.token;
  const who = t.name + (t.source === 'google' ? ' (akun Google)' : t.source === 'staff' ? ' (dicatat Tim IT)' : ' (tanpa login)');
  const subject = oneLine(`[${t.code}] Tiket baru: ${t.subject}`);
  const facts: [string, string][] = [
    ['Pelapor', who], ['Email', t.email || '-'], ['No. HP / WA', t.contact || '-'], ['Kategori', t.category || '-'],
    ['Lokasi', t.location || '-'], ['Jenjang', t.level || '-'], ['Dikirim', t.createdAt],
  ];
  const text = [
    `Tiket baru masuk di ${id.appName}.`,
    '',
    `Nomor tiket : ${t.code}`,
    `Judul       : ${t.subject}`,
    ...facts.map(([k, v]) => `${k.padEnd(12)}: ${v}`),
    '',
    'Uraian:',
    t.description,
    '',
    `Tangani di Dashboard: ${dashboard}`,
    `Halaman status (yang dilihat pelapor): ${status}`,
    t.email ? '\nBalas email ini untuk menghubungi pelapor langsung.' : '',
    '',
    `${id.appName} · ${id.school}`,
  ].join('\n');
  const row = (k: string, v: string) => `<tr><td style="padding:5px 12px 5px 0;color:#5E6B7E;width:110px;vertical-align:top">${esc(k)}</td><td style="padding:5px 0;color:#102245">${esc(v)}</td></tr>`;
  const html = `<!doctype html><html lang="id"><body style="margin:0;background:#F5F7FB;font-family:Arial,Helvetica,sans-serif;color:#1F2A3D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F7FB;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E1E7EF;border-radius:14px;overflow:hidden">
<tr><td style="background:#102245;color:#ffffff;padding:16px 24px"><div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;opacity:.8">Tiket baru · ${esc(id.appName)}</div>
<div style="font-size:20px;font-weight:700;margin-top:2px">${esc(t.code)}</div></td></tr>
<tr><td style="padding:22px 24px">
<h1 style="margin:0 0 14px;font-size:18px;color:#102245">${esc(t.subject)}</h1>
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px;margin:0 0 16px">${facts.map(([k, v]) => row(k, v)).join('')}</table>
<div style="font-size:12px;color:#5E6B7E;text-transform:uppercase;letter-spacing:.06em;margin:0 0 6px">Uraian</div>
<div style="white-space:pre-line;font-size:14px;line-height:1.6;padding:12px 14px;background:#F0F4FA;border-radius:10px;margin:0 0 20px">${esc(t.description)}</div>
<p style="margin:0 0 8px"><a href="${esc(dashboard)}" style="display:inline-block;background:#034EA2;color:#ffffff;text-decoration:none;padding:11px 20px;border-radius:10px;font-weight:600">Buka Dashboard</a>
&nbsp; <a href="${esc(status)}" style="color:#034EA2;font-size:13px">Lihat halaman status</a></p>
${t.email ? '<p style="margin:12px 0 0;font-size:13px;color:#5E6B7E">Balas email ini untuk menghubungi pelapor langsung.</p>' : ''}
</td></tr>
<tr><td style="padding:12px 24px;border-top:1px solid #E1E7EF;font-size:12px;color:#5E6B7E">Pemberitahuan otomatis untuk Tim IT ${esc(id.school)}. Atur di Pengaturan &gt; Email.</td></tr>
</table></td></tr></table></body></html>`;
  return { to, subject, text, html, replyTo: t.email || undefined };
}

/** Kalimat utama email perubahan status, per status baru. */
export const STATUS_MAIL_LEAD: Record<string, string> = {
  new: 'Tiket Anda dibuka kembali dan masuk antrean Tim IT.',
  in_progress: 'Tiket Anda sedang dikerjakan Tim IT.',
  waiting: 'Tim IT membutuhkan jawaban atau konfirmasi dari Anda agar tiket bisa dilanjutkan.',
  resolved: 'Tiket Anda sudah diselesaikan. Bila masalahnya masih terjadi, hubungi Tim IT dengan menyebut nomor tiket.',
  closed: 'Tiket Anda sudah ditutup.',
};

export type StatusMailData = { code: string; token: string | null; subject: string; name: string; status: string; note: string; assignee: string | null };

/** Email ke pelapor saat status tiket berubah, dengan pesan Tim IT (bila ada). */
export async function ticketStatusMail(to: string, t: StatusMailData, replyTo?: string): Promise<Mail> {
  const id = await identity();
  const label = TICKET_STATUS[t.status]?.[0] ?? t.status;
  const link = t.token ? appUrl() + '/tiket/' + t.token : '';
  const lead = STATUS_MAIL_LEAD[t.status] ?? 'Status tiket Anda berubah.';
  const subject = oneLine(`[${t.code}] Status tiket: ${label} — ${t.subject}`);
  const text = [
    `Halo ${t.name || 'Bapak/Ibu'},`,
    '',
    lead,
    '',
    `Nomor tiket : ${t.code}`,
    `Judul       : ${t.subject}`,
    `Status      : ${label}`,
    ...(t.assignee ? [`Petugas     : ${t.assignee}`] : []),
    ...(t.note ? ['', 'Pesan dari Tim IT:', t.note] : []),
    ...(link ? ['', 'Pantau status tiket di:', link] : []),
    '',
    t.status === 'waiting' ? 'Balas email ini atau hubungi Tim IT untuk menjawab.' : 'Sebutkan nomor tiket bila menghubungi Tim IT.',
    '',
    `${id.appName} · ${id.school}`,
  ].join('\n');
  const colors: Record<string, string> = { new: '#034EA2', in_progress: '#0B7285', waiting: '#B35C00', resolved: '#1E7B34', closed: '#5E6B7E' };
  const color = colors[t.status] ?? '#034EA2';
  const row = (k: string, v: string) => `<tr><td style="padding:5px 12px 5px 0;color:#5E6B7E;width:100px;vertical-align:top">${esc(k)}</td><td style="padding:5px 0;color:#102245;font-weight:600">${esc(v)}</td></tr>`;
  const html = `<!doctype html><html lang="id"><body style="margin:0;background:#F5F7FB;font-family:Arial,Helvetica,sans-serif;color:#1F2A3D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F7FB;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #E1E7EF;border-radius:14px;overflow:hidden">
<tr><td style="background:#034EA2;color:#ffffff;padding:18px 24px;font-size:18px;font-weight:700">${esc(id.appName)}<div style="font-size:13px;font-weight:400;opacity:.85">${esc(id.school)}</div></td></tr>
<tr><td style="padding:24px">
<p style="margin:0 0 12px">Halo ${esc(t.name || 'Bapak/Ibu')},</p>
<div style="margin:0 0 18px;padding:14px 16px;border-left:4px solid ${color};background:#F7F9FC;border-radius:8px">
<div style="font-size:12px;color:#5E6B7E;letter-spacing:.06em;text-transform:uppercase">Status tiket ${esc(t.code)}</div>
<div style="font-size:22px;font-weight:700;color:${color};margin:2px 0 6px">${esc(label)}</div>
<div style="font-size:14px;line-height:1.5">${esc(lead)}</div></div>
${t.note ? `<div style="font-size:12px;color:#5E6B7E;text-transform:uppercase;letter-spacing:.06em;margin:0 0 6px">Pesan dari Tim IT</div>
<div style="white-space:pre-line;font-size:14px;line-height:1.6;padding:12px 14px;background:#F0F4FA;border-radius:10px;margin:0 0 18px">${esc(t.note)}</div>` : ''}
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px;margin:0 0 18px">${row('Judul', t.subject)}${t.assignee ? row('Petugas', t.assignee) : ''}</table>
${link ? `<p style="margin:0 0 20px;text-align:center"><a href="${esc(link)}" style="display:inline-block;background:#034EA2;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600">Lihat status tiket</a></p>` : ''}
<p style="margin:0;font-size:13px;color:#5E6B7E">${t.status === 'waiting' ? 'Balas email ini atau hubungi Tim IT untuk menjawab.' : 'Sebutkan nomor tiket bila menghubungi Tim IT.'}</p>
</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #E1E7EF;font-size:12px;color:#5E6B7E">Email otomatis dari ${esc(id.appName)} · ${esc(id.school)}</td></tr>
</table></td></tr></table></body></html>`;
  return { to, subject, text, html, replyTo };
}

export type ReplyMailData = {
  id: number; code: string; subject: string; name: string; email: string; action: 'reply' | 'reopen' | 'confirm' | 'rate';
  body: string; rating: number | null; newStatus: string;
};

const REPLY_TITLE: Record<ReplyMailData['action'], string> = {
  reply: 'Balasan pelapor', reopen: 'Tiket dibuka lagi oleh pelapor', confirm: 'Pelapor mengonfirmasi selesai', rate: 'Penilaian layanan',
};

/** Pemberitahuan ke petugas (atau Tim IT bila belum ada petugas) saat pelapor membalas/membuka lagi/menilai lewat Tiket Saya. */
export async function ticketReplyTeamMail(to: string[], t: ReplyMailData): Promise<Mail> {
  const id = await identity();
  const link = appUrl() + '/admin/tickets/' + t.id;
  const title = REPLY_TITLE[t.action];
  const stars = t.rating ? '★'.repeat(t.rating) + '☆'.repeat(5 - t.rating) + ` (${t.rating}/5)` : '';
  const status = TICKET_STATUS[t.newStatus]?.[0] ?? t.newStatus;
  const subject = oneLine(`[${t.code}] ${title}: ${t.subject}`);
  const text = [
    `${title} — ${t.code}`,
    '',
    `Judul   : ${t.subject}`,
    `Pelapor : ${t.name}${t.email ? ' <' + t.email + '>' : ''}`,
    `Status  : ${status}`,
    ...(stars ? [`Nilai   : ${stars}`] : []),
    ...(t.body ? ['', t.action === 'confirm' || t.action === 'rate' ? 'Komentar:' : 'Pesan:', t.body] : []),
    '',
    `Buka tiket: ${link}`,
    '',
    `${id.appName} · ${id.school}`,
  ].join('\n');
  const html = `<!doctype html><html lang="id"><body style="margin:0;background:#F5F7FB;font-family:Arial,Helvetica,sans-serif;color:#1F2A3D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F7FB;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #E1E7EF;border-radius:14px;overflow:hidden">
<tr><td style="background:#102245;color:#ffffff;padding:16px 24px"><div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;opacity:.8">${esc(title)} · ${esc(id.appName)}</div>
<div style="font-size:20px;font-weight:700;margin-top:2px">${esc(t.code)}</div></td></tr>
<tr><td style="padding:22px 24px">
<h1 style="margin:0 0 6px;font-size:18px;color:#102245">${esc(t.subject)}</h1>
<p style="margin:0 0 16px;font-size:14px;color:#5E6B7E">${esc(t.name)}${t.email ? ' · ' + esc(t.email) : ''} · status <strong style="color:#102245">${esc(status)}</strong></p>
${stars ? `<p style="margin:0 0 14px;font-size:20px;color:#B35C00">${esc(stars)}</p>` : ''}
${t.body ? `<div style="white-space:pre-line;font-size:14px;line-height:1.6;padding:12px 14px;background:#F0F4FA;border-radius:10px;margin:0 0 20px">${esc(t.body)}</div>` : ''}
<p style="margin:0"><a href="${esc(link)}" style="display:inline-block;background:#034EA2;color:#ffffff;text-decoration:none;padding:11px 20px;border-radius:10px;font-weight:600">Buka tiket</a></p>
</td></tr>
<tr><td style="padding:12px 24px;border-top:1px solid #E1E7EF;font-size:12px;color:#5E6B7E">Pemberitahuan otomatis untuk Tim IT ${esc(id.school)}. Atur di Pengaturan &gt; Email.</td></tr>
</table></td></tr></table></body></html>`;
  return { to, subject, text, html, replyTo: t.email || undefined };
}

/** Penerima balasan pelapor: petugas tiket (bila aktif), selain itu semua penerima Tim IT. Kosong = tidak dikirim. */
export async function replyRecipients(assigneeEmail: string | null): Promise<string[]> {
  const cfg = await mailConfig();
  if (!cfg.enabled || !cfg.notifyTeam || mailIncomplete(cfg)) return [];
  return assigneeEmail && validEmail(assigneeEmail) ? [assigneeEmail.toLowerCase()] : teamRecipients(cfg);
}
