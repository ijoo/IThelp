# IThelp: panduan kerja untuk Claude Code

Aplikasi **IT Helpdesk** sekolah IPEKA. Pelapor (guru/staf) menyampaikan keluhan atau masalah IT, lalu Tim IT
menindaklanjutinya. Stack, installer, dan updater disalin dari **ITinv** (`/home/debian/ITinv`, Inventory IT) lalu
diganti namanya `itinv` → `ithelp`. Pengguna berbahasa Indonesia, jadi **semua jawaban, teks UI, komentar kode,
CHANGELOG, dan pesan commit memakai Bahasa Indonesia**. Branding IPEKA dipertahankan.

Dokumen lain:
- `README.md`: panduan pengguna/admin server (instalasi, perintah, peran, berdampingan dengan ITinv).
- `CHANGELOG.md`: riwayat semua versi (baca bagian teratas untuk tahu kondisi terbaru).
- `docs/ARCHITECTURE.md`: rincian arsitektur, alur data, dan jebakan teknis. **Baca sebelum mengubah kode inti.**

**Status:** halaman publik (`/`, `/lapor`, `/tiket/<token>`, `/kb`) sejak v0.2.0, email (Pengaturan > Email) sejak
v0.3.0, dan menu **Tiket** Tim IT (daftar per status + detail/tindak lanjut) sejak v0.5.0. Menu Master Data dihapus di v0.6.0;
Kategori dan Jenjang dikelola di Pengaturan (v0.7.0 / v0.6.0). Buat Tiket staf sejak v0.8.0; Tim IT, Laporan, dan Basis Pengetahuan sejak v0.9.0; Tiket Saya (pelapor) sejak v0.10.0. Semua menu sudah berisi
(`PLACEHOLDERS` di `config.ts` kosong, mekanismenya tetap untuk menu baru).

## Aturan wajib

1. **Setiap perubahan = rilis baru.**
   - Naikkan versi: patch untuk perbaikan, minor untuk fitur/menu baru, major untuk perubahan yang butuh langkah
     manual. Perintahnya `npm version X.Y.Z --no-git-tag-version`; aplikasi membaca versi dari `package.json`.
   - Tambahkan entri di **atas** `CHANGELOG.md`, dalam Bahasa Indonesia, dengan format `## X.Y.Z — YYYY-MM-DD`.
   - Jalankan `npx tsc --noEmit`, `npx vitest run`, dan `npm run build` (harus tanpa warning/error).
   - Commit, lalu `git tag -a vX.Y.Z -m vX.Y.Z` dan `git push -q origin main --tags`.
   - Pasang di server dengan `sudo ithelp-update`, lalu cek `curl -s http://127.0.0.1/api/health`: versi harus
     sesuai dan `ok:true`.
2. **Identitas commit:** `ijoo <1218068+ijoo@users.noreply.github.com>`, sudah diset di git config lokal repo.
   Jangan pernah memakai email pribadi pengguna. Akhiri pesan commit dengan baris `Co-Authored-By` yang diminta
   sistem.
3. **Jangan commit rahasia.** `.env.local`, `storage/`, dan `public/assets/vendor/` (hasil `scripts/copy-vendor.mjs`)
   di-gitignore. Jangan commit file sementara (cookie jar curl, screenshot, dump).
4. **Produksi berisi data asli pengguna.** Jangan reset, restore, impor, atau hapus data produksi untuk pengujian.
   Uji yang merusak data hanya di server dev (lihat "Development").
5. `/home/debian/ITinv` adalah aplikasi lain milik pengguna (bisa sedang dimatikan sementara, lihat README).
   Jangan ubah ITinv saat mengerjakan IThelp. `/home/debian/IT` (PHP lama) **read-only**.
6. Hentikan hanya proses yang Anda jalankan sendiri.
7. Bila pengguna bertanya "apakah sudah di commit dan di push?", **verifikasi** dulu (`git status --short`,
   `git fetch`, `git log -1 origin/main`, `git ls-remote --tags origin vX.Y.Z`), baru jawab.

## Stack

Next.js 16 (App Router, Turbopack), React 19, TypeScript, Node 24, PostgreSQL 17 (driver `postgres` /
postgres.js), Bootstrap 5.3 + Remix Icon + SweetAlert2 (disalin ke `public/assets/vendor`), vitest.
Tanpa ORM, tanpa framework CSS lain, tanpa state management klien. Halaman = Server Components; interaksi klien
ada di JS biasa di `public/assets/js/*.js` (dibundel ke `app.js` oleh `scripts/copy-vendor.mjs`).

## Peta folder

| Lokasi | Isi |
|---|---|
| `src/app/(admin)/admin/*` | Halaman panel (layout dengan sidebar). `page.tsx` = Dashboard (staf/pelapor) |
| `src/app/(admin)/admin/[slug]/page.tsx` | Placeholder "Segera hadir" untuk slug di `PLACEHOLDERS`. Menu yang dikerjakan dapat folder sendiri (rute statis menang atas `[slug]`), lalu slug-nya dihapus dari `PLACEHOLDERS` |
| `src/app/(admin)/admin/users` | Pengguna & Peran (superadmin): Tim IT / Pelapor, aktif/nonaktif |
| `src/app/(admin)/admin/categories` | Pengaturan > Kategori (superadmin): nama, ikon (`CATEGORY_ICONS` di `config.ts`, divalidasi server), urutan, aktif/nonaktif, hapus bila belum dipakai; minimal satu kategori aktif; handler `'/admin/categories'` |
| `src/app/(admin)/admin/levels` | Pengaturan > Jenjang (superadmin): tambah/ubah nama & urutan, hapus bila belum dipakai; handler `'/admin/levels'` |
| `src/app/(plain)` | Halaman publik (`page.tsx` = `/`, `lapor/`, `lapor/kirim/route.ts`, `tiket/[token]`, `kb/`), login, `/setup` |
| `src/app/do/[...path]/route.ts` | **Semua POST form panel** → handler di `src/lib/actions.ts` (key = path halaman) |
| `src/app/api/*` | JSON: `health`, `cron/drive`, `cron/log` |
| `src/app/auth/*` | Login PIN, Google OAuth (login + Drive), logout. `callback` membuat akun Pelapor otomatis |
| `src/app/denied/route.ts` | Pasang pesan "akses ditolak" lalu redirect (Server Component tidak bisa set cookie) |
| `src/lib/db.ts` | Helper SQL: `all`, `one`, `value`, `column`, `exec`, `insert`, `tx` |
| `src/lib/helpdesk.ts` | Query helpdesk: Dashboard, `createTicket` (nomor `HD-YYMM-NNNN` di `tx()`), `rateAllowed`/`rateHit`, `ticketByToken`, KB publik. Logika tiket lain ditambahkan di sini |
| `src/lib/tickets.ts` | Menu Tiket staf: `TICKET_VIEWS` (tab/URL per status), `ticketList`/`ticketCounts`, `ticketDetail` (+ timeline komentar & `ticket_events`), `updateTicket` (tx + `FOR UPDATE`, cek `tickets.version`, `TicketConflict`), `publicTimeline` (tanpa catatan internal) |
| `src/app/(admin)/admin/tickets/` | `list.tsx` (dipakai `tickets`, `tickets-new`, `-progress`, `-waiting`, `-done`) dan `[id]/page.tsx` (detail; form ke handler `'/admin/tickets'`) |
| `src/app/(admin)/admin/new-ticket` | Buat Tiket oleh Tim IT atas nama pelapor (`source='staff'`, `channel` dari `TICKET_CHANNELS`, status awal/prioritas/petugas lewat `createTicket`); handler `'/admin/new-ticket'` |
| `src/app/(admin)/admin/team` + `src/lib/team.ts` | Tim IT: `teamLoad()` (beban kerja), tombol Tersedia/Cuti (`users.available`), penugasan otomatis per kategori (`categories.default_assignee_id`, dipakai `createTicket({ auto_assign: true })` dari `/lapor/kirim`); handler `'/admin/team'` |
| `src/app/(admin)/admin/reports` + `src/lib/reports.ts` | Laporan: `readPeriod()` (preset menang atas from/to), `reportData()`, ekspor `src/app/reports/export/route.ts` (`reportRows`, staf saja) |
| `src/app/(admin)/admin/kb` + `src/lib/kb-admin.ts` | Kelola Basis Pengetahuan: daftar, `editor.tsx` (dipakai `new/` dan `[id]/`), `kbSave`; isi dipulihkan dari sessionStorage bila ditolak (`data-kb-editor` di forms.js); handler `'/admin/kb'` |
| `src/app/(admin)/admin/my-tickets` + `src/lib/my-tickets.ts` | Tiket Saya (pelapor): `myTicketList`/`myTicket` (selalu filter `requester_id` akun login), `myTicketAction` (reply/reopen/confirm/rate, tx + `FOR UPDATE` + cek `version`), `linkTicketsToUser` (dipanggil login Google); handler `'/admin/my-tickets'`; email ke petugas `sendReplyMail` |
| `src/lib/notify.ts` | Pengiriman email tiket di `after()`: `sendTicketMail`, `sendTeamMail`, `sendStatusMail` (tidak pernah melempar; hasil ke Log) |
| `src/lib/mail.ts` | Email keluar: `MAIL_PRESETS` (SMTP2GO SMTP/API, Gmail, M365, Brevo, Mailgun, SendGrid, SES, Zoho, lain), `mailConfig`/`mailSave` (settings `mail_*`), `sendMail` (nodemailer atau API SMTP2GO), `smtpError`, `teamRecipients` (Tim IT aktif + `mail_team_extra`), isi email `ticketReceivedMail` (pelapor), `ticketNewTeamMail` (Tim IT, Reply-To = pelapor), `ticketStatusMail` (perubahan status, Reply-To = petugas) |
| `src/lib/public.ts` | Halaman publik: `formToken`/`formTokenOk` (token formulir tanpa sesi), `reportMode()` (mode `google`/`name` + pelapor yang login) |
| `src/components/public.tsx` | `PublicShell` (header/nav/footer halaman publik); gaya di `public/assets/css/public.css` |
| `src/lib/actions.ts` | Handler form, dibungkus `guard()` (InventoryError → flash merah) |
| `src/lib/auth.ts` | Sesi, PIN (scrypt), peran, `requireStaff`, IP klien, cookie flash/reopen |
| `src/lib/config.ts` | Peran (`ROLES`), `TICKET_STATUS`, `STAFF_MENU`, `REQUESTER_MENU`, `PIN_ONLY_PAGES`, `REQUESTER_PAGES`, `PLACEHOLDERS` |
| `src/lib/menu.ts` | `menuFor(session)`: menu sidebar per peran (diuji di `tests/menu.test.ts`) |
| `src/lib/backup.ts`, `drive.ts` | Backup pg_dump/restore dan Google Drive |
| `src/lib/ssl.ts`, `server-info.ts` | Halaman Identitas & SSL, kartu server di Dashboard |
| `src/lib/log.ts` | Log aplikasi (`app_logs`), `logEvent`, `LOG_SOURCES` |
| `src/lib/theme.ts`, `settings.ts` | Tema (modern/compact/dark/auto) dan tabel `settings` |
| `src/components/ui.tsx` | Kerangka panel (`AdminPage`), `Csrf`, `TicketBadge`, `Pager`, `SortTh`, `Empty` |
| `public/assets/js/forms.js` | Modal tambah/ubah generik (`data-edit`, `data-edit-target`, `data-reopen`) |
| `migrations/NNN_*.sql` | Skema; dijalankan `scripts/migrate.mjs` (tabel `schema_migrations`) |
| `deploy/*` | systemd unit, nginx template, `ithelp-domain.sh`, backup/restore, `post-update.sh` |
| `install.sh`, `update.sh` | Installer VPS kosong dan `ithelp-update` (rilis per folder + rollback otomatis) |
| `scripts/dev-setup.sh` | Siapkan mesin development baru (DB dev, `.env.local`, git, build) |
| `tests/*.test.ts` | vitest (unit; tanpa DB) |

## Pola penting (ringkas; rinciannya di docs/ARCHITECTURE.md)

- **SQL** memakai placeholder `?`, yang diubah ke `$n` oleh `db.ts`. `tx(fn)` memakai advisory lock **727101**
  (ITinv 727002), dan tx bersarang ikut tx luar.
- **jsonb dengan postgres.js `unsafe`:**
  - kolom jsonb terbaca sebagai **string**, jadi perlu `JSON.parse`;
  - parameter jsonb **wajib** `?::text::jsonb`. Kalau hanya `?::jsonb`, nilainya jadi string JSON ganda.
- **Form:** `<form method="post" action="/do/admin/xxx">` + `<Csrf session={session} />`, lalu handler
  `'/admin/xxx'` di `actions.ts` mengembalikan URL redirect. Pesan dikirim lewat `setFlash()`, yang hanya
  berfungsi di route handler, bukan di Server Component. Gagal validasi di modal:
  `setReopen({ modal: '#id', data, error })` lalu render `<span hidden data-reopen=...>` (contoh: `users/page.tsx`).
- **Halaman** memanggil `await requireStaff('/admin/xxx')` di awal.
- **Isian dari URL/form:** cek kunci objek dengan `own(OBJ, key)`, jangan `key in OBJ` (lolos untuk `constructor`,
  `toString`). Id lewat `int()` (di luar rentang integer = 0). Karakter NUL dibuang di `readParams`, `formObject`, dan
  `str()` (PostgreSQL menolaknya); rute yang membaca `searchParams` langsung harus lewat `str()`. Tanggal dari isian
  dicek `isDate()` (tanggal yang benar-benar ada), bukan regex pola saja. Form dengan textarea panjang diberi
  `data-draft="kunci"` + `data-draft-restore` saat ada reopen: cookie reopen dipotong `fitCookie` (maks ±3,6 KB),
  isi utuh dipulihkan dari sessionStorage.
- **Peran:**

  | Peran | Sesi | Sumber | Boleh |
  |---|---|---|---|
  | `superadmin` | `kind='pin'` | PIN | semua |
  | `agent` (Tim IT) | `kind='staff'` | `users.role='agent'` | semua kecuali `PIN_ONLY_PAGES` |
  | `requester` (Pelapor) | `kind='staff'` | `users.role='requester'` | hanya `REQUESTER_PAGES` |

  - Peran dan `users.active` dibaca ulang setiap request (`getSession`).
  - Pelapor ditolak di `requireStaff` (→ `/denied?why=requester`), `do/route.ts` (POST hanya ke `REQUESTER_PAGES`),
    dan `apiSession` (403).
  - `REQUESTER_ONLY_PAGES` (Tiket Saya) mengalihkan staf ke `/admin/tickets`.
  - Handler khusus superadmin memanggil `requirePin(c)`.
- **Formulir publik `/lapor/kirim`** tidak punya sesi admin: wajib `sameOrigin` + `formTokenOk` + honeypot `website`
  + `rateAllowed` (hitung dengan `rateHit` hanya setelah berhasil). Bila pelapor login, `csrf` sesi juga dicek. Mode
  ditentukan `googleReady()`: sudah diatur → wajib login Google; belum → nama pelapor wajib.
- **Login Google `next`:** hanya tujuan yang lolos `safeNext()` (`src/lib/next.ts`: halaman publik `/lapor`, `/kb`,
  `/tiket`, dan `/admin/my-tickets[/<angka>]`). Jangan longgarkan regex-nya ke URL bebas (open redirect). Alurnya:
  `requireStaff(path, back)` → `/admin/login?next=` → tombol Google `/auth/login?next=` → state OAuth → callback.
  Uji di dev tanpa Google: `GOOGLE_AUTH_URL` + `GOOGLE_TOKEN_URL` ke server peniru (code = nonce), dan buka dev lewat
  host `APP_URL` (`localhost`, bukan `127.0.0.1`: cookie state ikut host).
- **Email:** kirim dari route handler lewat `after()` (next/server) supaya respons tidak menunggu SMTP; fungsi yang
  dipanggil di `after()` tidak boleh melempar (catat ke `logEvent('…', 'email', …)`). Subjek lewat `oneLine()`, isi HTML
  lewat `esc()`. Rahasia `mail_pass`/`mail_api_key` tidak pernah dirender ke halaman. Uji lokal: penangkap SMTP
  (`smtp-server` di scratchpad) dan `SMTP2GO_API_URL=http://127.0.0.1:PORT/...` untuk meniru API.
- **Tindak lanjut tiket** hanya lewat `updateTicket()`: ia mencatat `ticket_events`, mengisi `first_response_at` /
  `resolved_at` / `closed_at`, dan menaikkan `tickets.version`. Form detail mengirim `version`; versi beda =
  `TicketConflict` (reopen hanya menyimpan teks pesan/catatan, bukan status/prioritas/petugas yang basi). Email
  status dikirim handler lewat `after()` bila status berubah, ada email pelapor, `statusMailReady()`, dan `send_mail`.
- **Jangan pasang `referrer: 'no-referrer'` di halaman yang punya form POST**: browser lalu mengirim `Origin: null`
  dan `sameOrigin()` menolaknya. Tautan keluar cukup `rel="noopener noreferrer"`.
- **Tautan status tiket** `/tiket/<public_token>` adalah rahasia (token acak 18 byte). Jangan tampilkan catatan internal
  atau data pribadi lain di sana; jangan buat pencarian tiket publik berdasarkan nomor (`code` berurutan, mudah ditebak).
- **Data pelapor milik sendiri:** saat membuat halaman tiket untuk pelapor, selalu filter
  `requester_id = (SELECT id FROM users WHERE email = session.email)`. Jangan percaya id dari form/URL.
- **Pelaku** (kolom "dicatat oleh") diambil dari `actor()` (`src/lib/ctx.ts`, AsyncLocalStorage).
- **Kejadian penting** dicatat dengan `logEvent(level, source, message, detail)`. Sumber ada di `LOG_SOURCES`.
- Belum ada Trash. Bila nanti ada fitur hapus data penting (tiket, artikel), pertimbangkan membawa pola `trash.ts`
  dari ITinv.

## Melanjutkan di mesin / VPS lain

Kode dan dokumentasi ada di GitHub (`ijoo/IThelp`). Yang **tidak** ikut otomatis: `.env.local` + database dev,
akses push GitHub, dan catatan memory Claude (`~/.claude/projects/<folder>/memory`, khusus per mesin).

1. Siapkan mesin dev dengan satu perintah. Jalankan sebagai user biasa yang punya sudo, di Debian/Ubuntu:
   ```
   sudo apt install -y git && git clone https://github.com/ijoo/IThelp.git ~/IThelp && cd ~/IThelp && bash scripts/dev-setup.sh
   ```
   `scripts/dev-setup.sh` aman dijalankan berulang. Ia memasang paket sistem lewat `install.sh --deps-only`, membuat
   DB `ithelp_dev` (password acak, `citext`), `.env.local` (port 3200), identitas git noreply + remote SSH, lalu
   `npm ci`, migrasi, dan build. Opsi: `--db`, `--port`, `--no-build`, `--playwright`.
2. Bila skrip memperingatkan "belum bisa push", buat kunci dengan `ssh-keygen -t ed25519`, lalu tambahkan
   `~/.ssh/id_ed25519.pub` di GitHub > Settings > SSH keys.
3. Jalankan server dev, lalu buka `/setup` (token dicetak skrip dan ada di `.env.local`) dan isi PIN dev.
4. **Produksi tidak ikut pindah.** Untuk memindahkan produksi: unduh backup `.dump`, lalu di VPS baru jalankan
   `install.sh --repo https://github.com/ijoo/IThelp.git --restore FILE` (lihat README).

## Development

- **Server dev:**
  ```
  cd ~/IThelp && npm run build && (set -a; . ./.env.local; set +a; npx next start -p 3200)
  ```
  - `.env.local` menunjuk ke DB dev `ithelp_dev`. **Bukan DB produksi** (`ithelp`).
  - Untuk menghentikannya, cari pid next-server di `ss -ltnp | grep ':3200 '`. Mematikan pid `npx` saja tidak cukup.
- **Migrasi di dev:** `npm run migrate` (membaca `.env.local`).
- **Uji UI:** playwright. Taruh skrip di folder scratchpad sesi, bukan di repo. Login PIN lewat
  `/admin/login?pin=1`.
  - Untuk menguji Tim IT / Pelapor tanpa OAuth, sisipkan baris `users` dan `sessions` palsu di DB dev
    (`sessions.id = encode(sha256('TOKEN'::bytea), 'hex')`, `kind='staff'`, `email`, `csrf`), lalu set cookie
    `ithelp_session=TOKEN`.
  - Bersihkan data uji setelahnya.
- **Uji integrasi DB:** boleh membuat file test sementara yang mengecek `DATABASE_URL` mengandung `ithelp_dev`.
  Jalankan dengan env `.env.local`, lalu **hapus** file itu sebelum commit.
- Jangan uji perintah root (`ithelp-domain`, nginx) langsung di server produksi. Pakai sandbox: salin skrip, alihkan
  path ke folder sementara, dan stub `systemctl` / `nginx` / `curl` di `PATH`.

## Checklist saat mengisi menu / menambah fitur

- **Menu placeholder → halaman nyata:**
  1. buat `src/app/(admin)/admin/<slug>/page.tsx` dengan `requireStaff('/admin/<slug>')`;
  2. hapus slug dari `PLACEHOLDERS` dan tambahkan URL-nya ke daftar `real` di `tests/menu.test.ts`;
  3. handler form di `actions.ts` (`'/admin/<slug>'`), query di `src/lib/helpdesk.ts` (atau modul baru).
- **Halaman baru di luar menu yang ada:** tambahkan ke `STAFF_MENU` / `REQUESTER_MENU`. Bila boleh untuk pelapor,
  URL-nya otomatis masuk `REQUESTER_PAGES`. Bila khusus superadmin, tambahkan ke `PIN_ONLY_PAGES`.
- **Tabel/kolom baru:** buat file `migrations/00N_nama.sql` baru (jangan ubah migrasi lama). Restore `.dump`
  menjalankan `migrate()` setelahnya. Jumlah migrasi tampil di `/api/health`.
- **Pengaturan baru:** pakai `setting()` / `settingSet()` (tabel `settings` key/value).
- **Perubahan host** (nginx, systemd, folder): taruh di `deploy/post-update.sh`. Skrip itu dijalankan setiap
  `ithelp-update` sebagai root dan harus aman diulang. Instalasi baru dari `install.sh`.
- **Tema:** CSS baru harus terlihat benar di tema gelap (`theme-dark.css`, selector
  `html[data-bs-theme="dark"]`) dan kompak, serta di layar 390px. Tampilan v0.11 ada di `refresh.css` (dimuat setelah
  gaya lama, sebelum theme-dark/compact; token `--rf-*`, warna IPEKA). Status tiket pakai `<TicketBadge>` (`.ip-st`),
  prioritas `<PriorityBadge>` (`.ip-pri`), jangan `badge text-bg-*` baru. Teks minimal 12px, kontras ≥ 4,5:1.
  Halaman publik/login (v0.12) juga di `refresh.css`; di tema gelap `--ip-navy` berubah jadi warna teks terang, jadi
  latar/teks navy pakai hex `#102245` langsung.
- **Ikon:** hanya kelas `ri-*` yang ada di Remix Icon (dicek `tests/icons.test.ts`).
- Perbarui `README.md` bila ada perubahan yang terlihat pengguna atau admin server.
