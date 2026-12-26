// Bantuan halaman publik: token formulir bertanda tangan (tanpa sesi) dan siapa pelapornya.
import { getSession, googleReady, sign, unsign, type Session } from './auth';
import { one } from './db';

const FORM_MAX_AGE = 4 * 3600; // detik; formulir yang dibuka lebih lama harus dimuat ulang

/** Token tersembunyi di formulir /lapor: membuktikan formulir dibuka dari situs ini belum lama. */
export function formToken(): string {
  return sign('lapor.' + Math.floor(Date.now() / 1000));
}

export function formTokenOk(v: unknown): boolean {
  const data = unsign(typeof v === 'string' ? v : undefined);
  const m = data?.match(/^lapor\.(\d+)$/);
  if (!m) return false;
  const age = Math.floor(Date.now() / 1000) - Number(m[1]);
  return age >= 0 && age <= FORM_MAX_AGE;
}

export type Reporter = { id: number; name: string; email: string; role: string };

/**
 * Mode formulir: 'google' = Login Google sudah diatur, pelapor wajib masuk (reporter terisi bila sudah);
 * 'name' = Login Google belum diatur, pelapor mengetik namanya sendiri.
 */
export async function reportMode(): Promise<{ mode: 'google' | 'name'; session: Session | null; reporter: Reporter | null }> {
  const [ready, session] = await Promise.all([googleReady(), getSession()]);
  const reporter = session?.email
    ? await one<Reporter>("SELECT id, COALESCE(NULLIF(name, ''), split_part(email::text, '@', 1)) AS name, email::text AS email, role FROM users WHERE email = ? AND active", [session.email])
    : null;
  return { mode: ready ? 'google' : 'name', session, reporter };
}
