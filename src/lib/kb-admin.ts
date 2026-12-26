// Menu Basis Pengetahuan (Tim IT): kelola artikel solusi/FAQ. Yang terbit tampil di halaman publik /kb.
import { all, exec, insert, one, value } from './db';
import { PER_PAGE } from './config';
import { cleanMultiline } from './helpdesk';
import { InventoryError, clean, int } from './util';

export const KB_LIMITS = { title: 150, body: 20000 };

export type KbRow = { id: number; title: string; category: string | null; icon: string | null; published: boolean; author: string; updated_at: string; chars: number };

export async function kbAdminList(f: { q: string; status: string; category: number }, page: number) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (f.q) { where.push("(k.title ILIKE '%' || ? || '%' OR k.body ILIKE '%' || ? || '%')"); params.push(f.q, f.q); }
  if (f.status === 'published') where.push('k.published');
  if (f.status === 'draft') where.push('NOT k.published');
  if (f.category) { where.push('k.category_id = ?'); params.push(f.category); }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [rows, total, counts] = await Promise.all([
    all<KbRow>(`SELECT k.id, k.title, c.name::text AS category, c.icon, k.published, k.author, to_char(k.updated_at, 'YYYY-MM-DD HH24:MI') AS updated_at,
        length(k.body)::int AS chars
      FROM kb_articles k LEFT JOIN categories c ON c.id = k.category_id ${w}
      ORDER BY k.updated_at DESC, k.id DESC LIMIT ${PER_PAGE} OFFSET ${(page - 1) * PER_PAGE}`, params),
    value<number>(`SELECT count(*)::int FROM kb_articles k ${w}`, params),
    one<{ all: number; published: number; draft: number }>(`SELECT count(*)::int AS all, count(*) FILTER (WHERE published)::int AS published,
      count(*) FILTER (WHERE NOT published)::int AS draft FROM kb_articles`),
  ]);
  return { rows, total: total ?? 0, counts: counts ?? { all: 0, published: 0, draft: 0 } };
}

export async function kbAdminArticle(id: number) {
  if (!id) return null;
  return one<{ id: number; title: string; body: string; category_id: number | null; published: boolean; author: string; created_at: string; updated_at: string }>(
    `SELECT id, title, body, category_id, published, author, to_char(created_at, 'YYYY-MM-DD HH24:MI') AS created_at,
       to_char(updated_at, 'YYYY-MM-DD HH24:MI') AS updated_at FROM kb_articles WHERE id = ?`, [id]);
}

/** Simpan artikel (baru bila id kosong). Mengembalikan id. */
export async function kbSave(form: Record<string, unknown>, author: string): Promise<{ id: number; title: string; created: boolean; published: boolean }> {
  const id = int(form.id);
  const title = clean(form.title, KB_LIMITS.title + 1);
  if (!title) throw new InventoryError('Judul artikel wajib diisi.');
  if (title.length > KB_LIMITS.title) throw new InventoryError('Judul maksimal ' + KB_LIMITS.title + ' karakter.');
  const body = cleanMultiline(form.body, KB_LIMITS.body + 1);
  if (body.length > KB_LIMITS.body) throw new InventoryError('Isi artikel maksimal ' + KB_LIMITS.body.toLocaleString('id-ID') + ' karakter.');
  const published = Boolean(form.published);
  if (published && body.length < 20) throw new InventoryError('Isi artikel minimal 20 karakter sebelum diterbitkan. Simpan sebagai draf dulu bila belum selesai.');
  const categoryId = int(form.category_id) || null;
  if (categoryId && !(await value('SELECT 1 FROM categories WHERE id = ?', [categoryId]))) throw new InventoryError('Kategori tidak dikenal.');
  if (id) {
    const n = await exec('UPDATE kb_articles SET title = ?, body = ?, category_id = ?, published = ?, author = ?, updated_at = localtimestamp(0) WHERE id = ?',
      [title, body, categoryId, published, author, id]);
    if (!n) throw new InventoryError('Artikel tidak ditemukan.');
    return { id, title, created: false, published };
  }
  const newId = await insert('INSERT INTO kb_articles (title, body, category_id, published, author) VALUES (?, ?, ?, ?, ?)', [title, body, categoryId, published, author]);
  return { id: newId, title, created: true, published };
}
