// Menu sidebar per peran (dipisah dari ui.tsx supaya bisa diuji tanpa React/Next).
import { PIN_ONLY_PAGES, REQUESTER_MENU, REQUESTER_ONLY_PAGES, STAFF_MENU, type MenuItem, type Role } from './config';

export function menuFor(session: { role: Role; kind: 'pin' | 'staff' }): MenuItem[] {
  if (session.role === 'requester') return REQUESTER_MENU;
  const allowed = (url: string) => !REQUESTER_ONLY_PAGES.includes(url) && (session.kind === 'pin' || !PIN_ONLY_PAGES.includes(url));
  const filter = (items: MenuItem[]): MenuItem[] => items.flatMap((item) => {
    if (item.children) {
      const children = filter(item.children);
      return children.length ? [{ ...item, children }] : [];
    }
    return allowed(item.url ?? '') ? [item] : [];
  });
  return filter(STAFF_MENU);
}
