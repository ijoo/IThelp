// Tulis CSV untuk diunduh (ekspor Log; nanti laporan/tiket). Aman untuk Excel: UTF-8 BOM, formula dinetralkan.
import { str } from './util';

/** Cegah formula di Excel. */
function neutralize(v: unknown): string {
  const s = str(v);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function csvCell(v: unknown): string {
  const s = neutralize(v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** Isi CSV dengan BOM agar Excel membaca UTF-8. */
export function csvText(head: unknown[], rows: unknown[][]): string {
  return '\ufeff' + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function csvResponse(filename: string, head: unknown[], rows: unknown[][]): Response {
  return new Response(csvText(head, rows), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename.replace(/[^\w.\-]/g, '_')}"`,
      'Cache-Control': 'no-store',
    },
  });
}
