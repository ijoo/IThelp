import { describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }), headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({ redirect: () => { throw new Error('redirect'); } }));
vi.mock('../src/lib/settings', () => ({
  identity: async () => ({ appName: 'IT Helpdesk', school: 'Sekolah <IPEKA>', location: 'BSD' }),
  settings: async () => ({}), settingSet: async () => {},
}));

const { MAIL_PRESETS, mailIncomplete, smtpError, ticketReceivedMail } = await import('../src/lib/mail');

const base = { enabled: true, provider: 'smtp2go', host: 'mail.smtp2go.com', port: 587, security: 'starttls' as const, user: 'u', pass: 'p', apiKey: '',
  fromEmail: 'helpdesk@ipeka.sch.id', fromName: '', replyTo: '', notifyTicket: true };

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
