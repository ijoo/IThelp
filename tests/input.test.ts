// Isian dari URL/form yang aneh tidak boleh membuat galat: id di luar rentang integer, nama bawaan objek, cookie besar.
import { describe, expect, it } from 'vitest';
import { int, noNul, own, str } from '../src/lib/util';
import { formObject } from '../src/lib/form';
import { logFilter } from '../src/lib/log';
import { fitCookie } from '../src/lib/auth';
import { readPeriod } from '../src/lib/reports';
import { TICKET_STATUS } from '../src/lib/config';

describe('int()', () => {
  it('di luar rentang integer PostgreSQL = 0', () => {
    expect(int('99999999999')).toBe(0);
    expect(int('-99999999999')).toBe(0);
    expect(int('2147483647')).toBe(2147483647);
    expect(int('42')).toBe(42);
  });
});

describe('own()', () => {
  it('menolak kunci warisan objek', () => {
    expect(own(TICKET_STATUS, 'constructor')).toBe(false);
    expect(own(TICKET_STATUS, 'toString')).toBe(false);
    expect(own(TICKET_STATUS, '__proto__')).toBe(false);
    expect(own(TICKET_STATUS, 'new')).toBe(true);
  });
  it('preset laporan "toString" = bawaan 30 hari', () => {
    expect(readPeriod({ preset: 'toString' }, new Date(2026, 11, 26)).preset).toBe('30d');
  });
});

describe('fitCookie()', () => {
  it('data kecil tidak diubah', () => {
    const d = { modal: 'lapor', data: { subject: 'Printer' }, error: 'x' };
    expect(JSON.parse(decodeURIComponent(fitCookie(d)))).toEqual(d);
  });
  it('teks panjang dipotong sampai muat, isian pendek dan pesan galat tetap', () => {
    const d = { modal: 'lapor', data: { subject: 'Printer rusak', description: 'Printer di ruang guru macet. '.repeat(200) }, error: 'Formulir kedaluwarsa.' };
    const out = fitCookie(d);
    expect(out.length).toBeLessThanOrEqual(3600);
    const back = JSON.parse(decodeURIComponent(out));
    expect(back.data.subject).toBe('Printer rusak');
    expect(back.error).toBe('Formulir kedaluwarsa.');
    expect(d.data.description.startsWith(back.data.description)).toBe(true);
    expect(back.data.description.length).toBeGreaterThan(500);
  });
  it('huruf non-ASCII juga muat', () => {
    expect(fitCookie({ data: { note: 'é'.repeat(4000), internal: '中'.repeat(4000) } }).length).toBeLessThanOrEqual(3600);
  });
});

describe('karakter NUL (ditolak PostgreSQL)', () => {
  it('dibuang dari str(), noNul(), dan formObject()', () => {
    expect(noNul('a\u0000b\u0000')).toBe('ab');
    expect(str('x\u0000y')).toBe('xy');
    const fd = new FormData();
    fd.append('subject', 'Judul\u0000');
    fd.append('ids[]', '1\u00002');
    expect(formObject(fd)).toEqual({ subject: 'Judul', ids: ['12'] });
  });
  it('logFilter: q bersih, level bawaan objek ditolak', () => {
    const f = logFilter({ q: 'a\u0000b', level: 'constructor' });
    expect(f.q).toBe('ab');
    expect(f.level).toBe('');
  });
});

describe('readPeriod: tanggal yang tidak ada', () => {
  const now = new Date(2026, 11, 26);
  it('2026-02-30, 2026-13-45, 0000-01-01 jatuh ke preset bawaan', () => {
    for (const [from, to] of [['2026-02-30', '2026-03-05'], ['2026-13-45', '2026-12-01'], ['0000-01-01', '0000-02-01']]) {
      expect(readPeriod({ from, to }, now).preset).toBe('30d');
    }
  });
  it('tanggal valid tetap dipakai', () => {
    expect(readPeriod({ from: '2026-12-01', to: '2026-12-20' }, now)).toMatchObject({ from: '2026-12-01', to: '2026-12-20', preset: 'custom' });
  });
});
