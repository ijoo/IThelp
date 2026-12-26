import { describe, expect, it, vi } from 'vitest';

// public.ts / google.ts memakai next/headers lewat auth.ts; cukup stub supaya modul bisa dimuat tanpa Next.
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }), headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({ redirect: () => { throw new Error('redirect'); } }));

const { safeNext } = await import('../src/lib/google');
const { formToken, formTokenOk } = await import('../src/lib/public');
const { cleanMultiline } = await import('../src/lib/helpdesk');
const { sign } = await import('../src/lib/auth');

describe('safeNext (tujuan setelah login Google)', () => {
  it('menerima halaman publik', () => {
    for (const p of ['/lapor', '/kb', '/kb/12', '/tiket/abc-DEF_123', '/admin/my-tickets', '/admin/my-tickets/42']) expect(safeNext(p)).toBe(p);
  });
  it('menolak URL luar dan halaman lain', () => {
    for (const p of ['https://evil.example', '//evil.example', '/admin', '/lapor/../admin', '/lapor?x=1', '/kb/a/b', '/admin/my-tickets/abc', '/admin/my-tickets/1/x', '/admin/my-ticketsx', '/admin/tickets/1', '', null, 5]) expect(safeNext(p)).toBe('');
  });
});

describe('token formulir /lapor', () => {
  it('token baru sah, token rusak/asing ditolak', () => {
    expect(formTokenOk(formToken())).toBe(true);
    expect(formTokenOk(formToken() + 'x')).toBe(false);
    expect(formTokenOk('lapor.123')).toBe(false);
    expect(formTokenOk(sign('csrf.' + Math.floor(Date.now() / 1000)))).toBe(false);
    expect(formTokenOk(undefined)).toBe(false);
  });
  it('kedaluwarsa setelah 4 jam', () => {
    expect(formTokenOk(sign('lapor.' + (Math.floor(Date.now() / 1000) - 5 * 3600)))).toBe(false);
    expect(formTokenOk(sign('lapor.' + (Math.floor(Date.now() / 1000) - 3600)))).toBe(true);
  });
});

describe('cleanMultiline', () => {
  it('merapikan baris dan memotong panjang', () => {
    expect(cleanMultiline('  a  b \r\n\r\n\r\n\r\nc\t\td  ', 100)).toBe('a b\n\nc d');
    expect(cleanMultiline('abcdef', 3)).toBe('abc');
    expect(cleanMultiline(undefined, 10)).toBe('');
  });
});
