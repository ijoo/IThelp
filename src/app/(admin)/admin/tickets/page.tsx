// Menu Tiket: daftar tiket (all). Isi halaman ada di tickets/list.tsx.
import type { SearchParams } from '@/lib/page';
import { TicketListPage } from './list';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <TicketListPage view="all" searchParams={searchParams} />;
}
