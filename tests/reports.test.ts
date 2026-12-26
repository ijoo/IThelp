import { describe, expect, it } from 'vitest';
import { readPeriod } from '../src/lib/reports';

const now = new Date(2026, 11, 26, 10, 0); // 26 Des 2026

describe('readPeriod', () => {
  it('bawaan 30 hari terakhir termasuk hari ini', () => {
    expect(readPeriod({}, now)).toMatchObject({ from: '2026-11-27', to: '2026-12-26', preset: '30d' });
  });
  it('bulan lalu dan tahun ini', () => {
    expect(readPeriod({ preset: 'lastmonth' }, now)).toMatchObject({ from: '2026-11-01', to: '2026-11-30' });
    expect(readPeriod({ preset: 'year' }, now)).toMatchObject({ from: '2026-01-01', to: '2026-12-26' });
    expect(readPeriod({ preset: 'lastmonth' }, new Date(2026, 0, 15))).toMatchObject({ from: '2025-12-01', to: '2025-12-31' });
  });
  it('preset menang atas tanggal; tanpa preset = periode khusus', () => {
    expect(readPeriod({ preset: '7d', from: '2026-01-01', to: '2026-01-31' }, now)).toMatchObject({ from: '2026-12-20', preset: '7d' });
    expect(readPeriod({ preset: '', from: '2026-01-01', to: '2026-01-31' }, now)).toMatchObject({ from: '2026-01-01', to: '2026-01-31', preset: 'custom' });
  });
  it('tanggal terbalik ditukar, tidak valid diabaikan, rentang dibatasi', () => {
    expect(readPeriod({ from: '2026-03-01', to: '2026-02-01' }, now)).toMatchObject({ from: '2026-02-01', to: '2026-03-01' });
    expect(readPeriod({ from: "2026-01-01'; --", to: '2026-02-01' }, now).preset).toBe('30d');
    expect(readPeriod({ from: '2000-01-01', to: '2026-12-26' }, now).from > '2023-01-01').toBe(true);
  });
});
