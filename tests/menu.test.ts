import { describe, expect, it } from 'vitest';
import { menuFor } from '../src/lib/menu';
import { PIN_ONLY_PAGES, PLACEHOLDERS, REQUESTER_MENU, REQUESTER_ONLY_PAGES, REQUESTER_PAGES, STAFF_MENU, type MenuItem } from '../src/lib/config';

const urls = (m: MenuItem[]): string[] => m.flatMap((i) => (i.children ? urls(i.children) : i.url ? [i.url] : []));

describe('menuFor', () => {
  it('superadmin (PIN) melihat semua menu staff, kecuali halaman khusus pelapor', () => {
    const u = urls(menuFor({ role: 'superadmin', kind: 'pin' }));
    for (const p of PIN_ONLY_PAGES) expect(u).toContain(p);
    for (const p of REQUESTER_ONLY_PAGES) expect(u).not.toContain(p);
    expect(u).toContain('/admin/tickets');
  });

  it('Tim IT tidak melihat Pengaturan sistem', () => {
    const u = urls(menuFor({ role: 'agent', kind: 'staff' }));
    for (const p of PIN_ONLY_PAGES) expect(u).not.toContain(p);
    expect(u).toContain('/admin/tickets');
    expect(u).toContain('/admin/new-ticket');
  });

  it('pelapor hanya melihat menu pelapor', () => {
    const u = urls(menuFor({ role: 'requester', kind: 'staff' }));
    expect(u).toEqual(urls(REQUESTER_MENU));
    expect(u).not.toContain('/admin/tickets');
    expect(REQUESTER_PAGES).toContain('/admin/my-tickets');
  });

  it('setiap menu punya halaman: placeholder, atau halaman nyata', () => {
    const real = ['/admin', '/admin/tickets', '/admin/tickets-new', '/admin/tickets-progress', '/admin/tickets-waiting', '/admin/tickets-done', '/admin/new-ticket', '/admin/team', '/admin/reports', '/admin/kb', '/admin/my-tickets', '/lapor', '/kb', '/admin/identity', '/admin/users', '/admin/categories', '/admin/levels', '/admin/google', '/admin/email', '/admin/backup', '/admin/pin', '/admin/logs'];
    for (const u of new Set([...urls(STAFF_MENU), ...urls(REQUESTER_MENU)])) {
      expect(real.includes(u) || u.replace('/admin/', '') in PLACEHOLDERS, u).toBe(true);
    }
  });
});
