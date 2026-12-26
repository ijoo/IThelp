// Menu Tiket: daftar tiket (done). Isi halaman ada di tickets/list.tsx.
import type { SearchParams } from '@/lib/page';
import { TicketListPage } from '../tickets/list';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <TicketListPage view="done" searchParams={searchParams} />;
}
