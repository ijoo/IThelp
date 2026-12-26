// Menu Tiket: daftar tiket (waiting). Isi halaman ada di tickets/list.tsx.
import type { SearchParams } from '@/lib/page';
import { TicketListPage } from '../tickets/list';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <TicketListPage view="waiting" searchParams={searchParams} />;
}
