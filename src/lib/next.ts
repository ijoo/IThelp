// Tujuan setelah login (?next=). Fungsi murni tanpa impor, dipakai auth.ts, google.ts, dan halaman login.

/**
 * Tujuan yang diizinkan: halaman publik IThelp (/lapor, /kb, /kb/<id>, /tiket/<token>) dan Tiket Saya
 * (/admin/my-tickets, /admin/my-tickets/<angka>). Selain itu '' (bukan URL luar: cegah open redirect).
 * Jangan longgarkan ke pola bebas.
 */
export function safeNext(next: unknown): string {
  const n = typeof next === 'string' ? next : '';
  return /^\/(lapor|kb|tiket)(\/[\w-]*)?$/.test(n) || /^\/admin\/my-tickets(\/\d{1,10})?$/.test(n) ? n : '';
}
