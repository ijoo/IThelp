import { describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }), headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({ redirect: () => { throw new Error('redirect'); } }));
vi.mock('../src/lib/settings', () => ({
  identity: async () => ({ appName: 'IT Helpdesk', school: 'Sekolah <IPEKA>', location: 'BSD' }),
  settings: async () => ({}), settingSet: async () => {},
}));

const { MAIL_PRESETS, STATUS_MAIL_LEAD, mailIncomplete, smtpError, splitEmails, ticketNewTeamMail, ticketReceivedMail, ticketStatusMail } = await import('../src/lib/mail');

const base = { enabled: true, provider: 'smtp2go', host: 'mail.smtp2go.com', port: 587, security: 'starttls' as const, user: 'u', pass: 'p', apiKey: '',
  fromEmail: 'helpdesk@ipeka.sch.id', fromName: '', replyTo: '', notifyTicket: true, notifyTeam: true, teamExtra: [] as string[], notifyStatus: true };

describe('pilihan penyedia', () => {
  it('setiap preset SMTP punya host/port/keamanan, kecuali SMTP lain', () => {
    for (const [k, p] of Object.entries(MAIL_PRESETS)) {
      if (p.transport === 'api' || k === 'custom') continue;
      expect(p.host, k).toMatch(/^[a-z0-9.-]+$/);
      expect(p.port, k).toBeGreaterThan(0);
      expect(['starttls', 'ssl'], k).toContain(p.security);
    }
    expect(MAIL_PRESETS.smtp2go.host).toBe('mail.smtp2go.com');
    expect(MAIL_PRESETS.smtp2go_api.transport).toBe('api');
  });
});

describe('mailIncomplete', () => {
  it('mengenali konfigurasi kurang', () => {
    expect(mailIncomplete(base)).toBeNull();
    expect(mailIncomplete({ ...base, fromEmail: '' })).toMatch(/pengirim/);
    expect(mailIncomplete({ ...base, host: '' })).toMatch(/Host/);
    expect(mailIncomplete({ ...base, provider: 'smtp2go_api' })).toMatch(/API Key/);
    expect(mailIncomplete({ ...base, provider: 'smtp2go_api', apiKey: 'api-x' })).toBeNull();
  });
});

describe('smtpError', () => {
  it('memberi penyebab yang bisa dipahami', () => {
    expect(smtpError({ code: 'EAUTH', message: '535 bad' })).toMatch(/Login SMTP ditolak/);
    expect(smtpError({ code: 'ETIMEDOUT', message: 'timeout' })).toMatch(/Tidak bisa terhubung/);
    expect(smtpError({ code: 'EDNS', message: 'getaddrinfo ENOTFOUND x' })).toMatch(/tidak ditemukan/);
    expect(smtpError(new Error('ssl3_get_record:wrong version number'))).toMatch(/465/);
  });
});

describe('ticketReceivedMail', () => {
  it('berisi nomor tiket dan tautan, HTML di-escape, subjek satu baris', async () => {
    const m = await ticketReceivedMail('a@ipeka.sch.id', {
      code: 'HD-2612-0007', token: 'tok123', subject: 'Printer <b>rusak</b>\r\nBcc: x@evil', category: 'Printer', name: 'Bu "Ani"', description: '',
    });
    expect(m.subject).toBe('[HD-2612-0007] Tiket diterima: Printer <b>rusak</b> Bcc: x@evil');
    expect(m.subject).not.toMatch(/[\r\n]/);
    expect(m.text).toContain('HD-2612-0007');
    expect(m.text).toContain('/tiket/tok123');
    expect(m.html).toContain('Printer &lt;b&gt;rusak&lt;/b&gt;');
    expect(m.html).toContain('Sekolah &lt;IPEKA&gt;');
    expect(m.html).not.toContain('<b>rusak');
  });
});

describe('splitEmails', () => {
  it('memisah koma/titik koma/spasi/baris, huruf kecil, tanpa duplikat', () => {
    expect(splitEmails(' A@x.id, b@x.id;\nc@x.id  a@x.id ')).toEqual(['a@x.id', 'b@x.id', 'c@x.id']);
    expect(splitEmails('')).toEqual([]);
  });
});

describe('ticketNewTeamMail', () => {
  const data = { code: 'HD-2612-0009', token: 'tok9', subject: 'WiFi mati', category: 'Jaringan / Internet', name: 'Pak <Joko>',
    description: 'Baris 1\n<script>x</script>', email: 'joko@contoh.com', contact: '0812', location: 'Lab', level: 'SH', source: 'web' as const, createdAt: '2026-12-26 10:00' };
  it('ke banyak penerima, Reply-To = email pelapor, isi lengkap dan aman', async () => {
    const m = await ticketNewTeamMail(['a@ipeka.sch.id', 'b@ipeka.sch.id'], data);
    expect(m.to).toEqual(['a@ipeka.sch.id', 'b@ipeka.sch.id']);
    expect(m.replyTo).toBe('joko@contoh.com');
    expect(m.subject).toBe('[HD-2612-0009] Tiket baru: WiFi mati');
    for (const s of ['Pak <Joko> (tanpa login)', '0812', 'Lab', 'SH', 'Baris 1', '/admin']) expect(m.text).toContain(s);
    expect(m.html).toContain('&lt;script&gt;');
    expect(m.html).not.toContain('<script>');
  });
  it('tanpa email pelapor: tanpa Reply-To khusus', async () => {
    const m = await ticketNewTeamMail(['a@ipeka.sch.id'], { ...data, email: '' });
    expect(m.replyTo).toBeUndefined();
    expect(m.text).not.toContain('Balas email ini');
  });
});

describe('ticketStatusMail', () => {
  it('status, pesan Tim IT (di-escape), tautan, dan Reply-To petugas', async () => {
    const m = await ticketStatusMail('joko@contoh.com', {
      code: 'HD-2612-0003', token: 'tok3', subject: 'Printer', name: 'Pak Joko', status: 'waiting', note: 'Merek printernya apa?\n<b>tolong</b>', assignee: 'Agus IT',
    }, 'agus@ipeka.sch.id');
    expect(m.subject).toBe('[HD-2612-0003] Status tiket: Menunggu pelapor — Printer');
    expect(m.replyTo).toBe('agus@ipeka.sch.id');
    for (const s of [STATUS_MAIL_LEAD.waiting, 'Merek printernya apa?', 'Agus IT', '/tiket/tok3', 'Balas email ini']) expect(m.text).toContain(s);
    expect(m.html).toContain('&lt;b&gt;tolong&lt;/b&gt;');
  });
  it('setiap status punya kalimat utama; tanpa pesan tidak ada blok pesan', async () => {
    for (const s of ['new', 'in_progress', 'waiting', 'resolved', 'closed']) expect(STATUS_MAIL_LEAD[s]).toBeTruthy();
    const m = await ticketStatusMail('a@x.id', { code: 'HD-1', token: null, subject: 'X', name: '', status: 'resolved', note: '', assignee: null });
    expect(m.text).not.toContain('Pesan dari Tim IT');
    expect(m.text).not.toContain('/tiket/');
    expect(m.text).toContain('Bapak/Ibu');
  });
});
