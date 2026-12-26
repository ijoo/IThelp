// Login admin: email sekolah lewat Google (utama) atau PIN (cadangan).
import { redirect } from 'next/navigation';
import { getSession, googleReady, pinIsSet, readFlash } from '@/lib/auth';
import { identity, setupDone } from '@/lib/settings';
import { ModernLogin } from '@/components/login';
import { readParams, type SearchParams } from '@/lib/page';
import { safeNext } from '@/lib/next';

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  if (!(await setupDone())) redirect('/setup');
  const p = await readParams(searchParams);
  const next = safeNext(p.next);
  if (await getSession()) redirect(next || '/admin');
  const [google, pinSet, flash, id] = await Promise.all([googleReady(), pinIsSet(), readFlash(), identity()]);
  const pinError = p.pin === '1';
  return <ModernLogin id={id} google={google} pinSet={pinSet} flash={flash} pinError={pinError} next={next} />;
}
