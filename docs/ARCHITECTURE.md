# Arsitektur IThelp

Pelengkap `CLAUDE.md`. Isinya: cara kerja tiap bagian, keputusan desain, dan jebakan yang pernah terjadi. Bila kode
berubah, perbarui dokumen ini di commit yang sama. Bagian generik (server, backup, SSL, tema, log) sama dengan ITinv.

## 1. Server produksi (hasil install.sh)

| Lokasi | Isi |
|---|---|
| `/opt/ithelp/releases/<waktu>` | Satu folder per versi yang dibangun (3 terakhir disimpan) |
| `/opt/ithelp/app` | Symlink ke rilis aktif |
| `/opt/ithelp/repo` | Clone git (sumber `ithelp-update`); sumbernya dicatat di `/etc/ithelp/deploy` |
| `/etc/ithelp/env` | Environment service: `PORT`, `APP_URL`, `DATABASE_URL`, `AUTH_SECRET`, `SETUP_TOKEN`, `BACKUP_DIR`, `TZ`, opsional `SSL_MODE=proxy` |
| `/var/backups/ithelp` | Backup `.dump` (harian, manual, `sebelum-*`) |
| `/var/lib/ithelp` | Jembatan SSL: `ssl-request/request.json` (ditulis aplikasi) dan `ssl-status.json` (ditulis root) |
| `/usr/local/sbin/ithelp-*` | Perintah server: `update`, `backup`, `restore`, `domain`, `reset-pin` |

**Komponen yang berjalan:**
- Service `ithelp` (user `ithelp`, `next start` di `127.0.0.1:$PORT`, bawaan 3001) dan nginx di depannya.
- Database PostgreSQL `ithelp`.
- Timer:

| Timer | Jadwal | Tugas |
|---|---|---|
| `ithelp-backup.timer` | 23.00 zona waktu sekolah | Backup harian (menunggu `/api/health` siap), lalu `POST /api/cron/drive` (jadwal Google Drive) |
| `ithelp-certbot.timer` | Tiap 6 jam | `ithelp-domain --renew` |
| `ithelp-ssl.path` | Saat ada permintaan | Menjalankan `ithelp-domain --apply-request` sebagai root ketika aplikasi menulis permintaan SSL |

**Alur `ithelp-update`** (`update.sh`):
1. Backup database.
2. Ambil kode ke folder rilis baru.
3. `npm ci` + build. Versi lama tetap melayani selama proses ini.
4. Hentikan service.
5. Jalankan migrasi.
6. Pindahkan symlink.
7. Jalankan `deploy/post-update.sh`.
8. Start service, lalu cek `/api/health`. Bila gagal, kembali otomatis ke rilis sebelumnya. Database tidak ikut
   dikembalikan.

Skrip root memanggil endpoint aplikasi dengan header `X-Cron-Key = HMAC-SHA256(AUTH_SECRET, "ithelp-cron")`:
- `/api/cron/log` untuk menulis Log;
- `/api/cron/drive` untuk tugas harian.

## 2. Request dan halaman

- **Halaman** adalah Server Component yang memanggil `requireStaff(path)`. Fungsi ini:
  - redirect ke login bila tidak ada sesi;
  - redirect ke `/denied?why=requester|pin` bila peran tidak boleh membuka halaman itu;
  - mengalihkan staf dari `REQUESTER_ONLY_PAGES` (Tiket Saya) ke `/admin/tickets`.
  - `/denied` adalah route handler: ia memasang pesan flash lalu redirect ke `/admin`.
- **Placeholder menu:** `src/app/(admin)/admin/[slug]/page.tsx` merender kartu "Segera hadir" untuk slug di
  `PLACEHOLDERS` (judul, ikon, rencana isi), selain itu `notFound()`. Rute statis (`admin/tickets/page.tsx`) otomatis
  menang atas `[slug]`, jadi mengisi menu cukup dengan membuat foldernya.
- **Form** di-POST ke `/do/<path halaman>`. `src/app/do/[...path]/route.ts` mengecek:
  - ada sesi;
  - CSRF (field `csrf`, dicocokkan dengan `sessions.csrf`) dan asal request sama (`sameOrigin`, juga menerima host
    `APP_URL` untuk kasus reverse proxy);
  - pelapor hanya boleh POST ke `REQUESTER_PAGES`;
  - non-PIN tidak boleh POST ke `PIN_ONLY_PAGES`.

  Setelah itu handler `actions.ts` dijalankan di dalam `runAs(actor)` dan `guard()`, lalu dijawab dengan
  redirect 303. Error `InventoryError` menjadi flash merah (nama kelas dipertahankan dari ITinv). Error lain
  dilempar ulang (HTTP 500) dan dicatat ke Log oleh `src/instrumentation.ts` (`onRequestError`).
- **Isi ulang form setelah validasi gagal:** `setReopen({ modal, data, error })` memakai cookie `ithelp_reopen`;
  halaman merender `<span hidden data-reopen="#modal" data-reopen-data=... data-reopen-error=...>` dan
  `public/assets/js/forms.js` membuka modal lagi (mendukung `RadioNodeList`).
- **API JSON:** `apiSession()` di `form.ts` mewajibkan header `x-csrf-token` untuk non-GET. Pelapor mendapat 403.

## 3. Autentikasi dan peran

- **Sesi:**
  - Cookie `ithelp_session` berisi token acak. Tabel `sessions` menyimpan `id = sha256(token)`, `kind` (`pin`/`staff`),
    `email`, dan `csrf`.
  - Pesan flash memakai cookie `ithelp_flash` (60 detik).
- **PIN superadmin:** 6 digit, di-hash dengan **scrypt** (`settings.admin_pin`). Salah 5 kali per IP mengunci 15 menit
  (tabel `login_attempts`). Lupa PIN: `sudo ithelp-reset-pin`.
- **Google OAuth** (`/auth/login` → `/auth/callback`):
  - `googleCallback()` (`google.ts`) menolak email yang domainnya tidak ada di `settings.google_domains`.
  - Email ada di `users` dan nonaktif → ditolak. Belum ada → dibuat sebagai `requester` (Pelapor).
  - `users.role` (`agent`/`requester`) dan `users.active` dibaca ulang di setiap `getSession`; sesi pengguna yang
    hilang/nonaktif dihapus. Menonaktifkan pengguna juga menghapus sesinya.
- **Menu per peran:** `menuFor()` di `src/lib/menu.ts`. Superadmin = `STAFF_MENU` penuh; Tim IT = tanpa
  `PIN_ONLY_PAGES`; keduanya tanpa `REQUESTER_ONLY_PAGES`; Pelapor = `REQUESTER_MENU`.
- **IP klien** (`clientIp` di `auth.ts`): dari `X-Real-IP` yang dipasang nginx; header Cloudflare hanya dipercaya
  dari rentang IP Cloudflare; dalam mode reverse proxy, nginx `real_ip` membaca `X-Forwarded-For` dari jaringan
  privat.

## 4. Database

- **Skema:**
  - `001_init.sql`: `settings`, `login_attempts`, `sessions`, `users`, `app_logs`;
  - `002_helpdesk.sql`: `levels`, `categories` (ikon, `default_assignee_id`), `priorities` (`response_hours`,
    `resolve_hours`, warna badge), `locations`, `tickets`, `ticket_comments` (`internal`), `kb_articles`, plus nilai
    awal kategori, prioritas, dan jenjang.
- **Tiket:** `code` unik untuk ditampilkan (rencana format `HD-YYMM-NNNN`); status `new`, `in_progress`, `waiting`,
  `resolved`, `closed` (`TICKET_STATUS`, `OPEN_STATUS` di `config.ts`). Cap waktu `first_response_at`,
  `resolved_at`, `closed_at` dipakai untuk SLA dan laporan. `requester_name` menyimpan nama bila tiket dibuat Tim
  IT atas nama orang yang belum punya akun.
- Teks yang dicari tanpa peduli huruf besar/kecil memakai `citext`. Penulisan yang perlu cek-lalu-simpan (mis. nomor
  tiket berurutan) dijalankan di `tx()`.
- **Jebakan postgres.js:** lihat CLAUDE.md (jsonb dibaca sebagai string; parameter jsonb harus `?::text::jsonb`).
- `backupToc()` (`backup.ts`) mengenali backup IThelp dari tabel `tickets` + `settings`, jadi backup ITinv
  ditolak.

## 5. Fitur dan modulnya

**Dashboard** (`admin/page.tsx`, `dashboard-modern.tsx`, `src/lib/helpdesk.ts`)
- Staf: `staffDashboard()` (hitungan per status, tiket aktif tanpa petugas, per kategori, per prioritas, beban per
  petugas Tim IT). Superadmin juga mendapat kartu server (`server-info.ts`) dan peringatan Log/layanan.
- Pelapor: `requesterDashboard(email)` (hitungan dan 5 tiket terakhir miliknya).
- Gaya di `public/assets/css/dashboard.css` (kelas `.ip-dash-*`); warna status memakai token `--seg-*` yang juga
  di-override di `theme-dark.css`.

**Halaman publik** (`src/app/(plain)`, `src/components/public.tsx`, `src/lib/public.ts`, CSS `public.css`)
- `/` tidak lagi redirect ke `/admin`: halaman depan dengan Buat Tiket, pencarian KB, kategori, dan artikel terbaru.
  Semua halaman publik redirect ke `/setup` bila setup belum selesai.
- `/lapor` (formulir) → `POST /lapor/kirim` (route handler). Urutan cek: setup, `sameOrigin` + `formTokenOk`
  (token `sign('lapor.<epoch>')`, berlaku 4 jam), honeypot `website`, mode (`reportMode()`), CSRF sesi bila login,
  `rateAllowed('lapor:<ip|email>')`, validasi, `createTicket()`, `rateHit()`, `logEvent('ticket')`, redirect 303 ke
  `/tiket/<token>`. Gagal validasi: flash + `setReopen({ modal: 'lapor', data, error })`, formulir diisi ulang.
- Mode Google (`googleReady()`): tanpa sesi ber-email, `/lapor` menampilkan kartu "Masuk dengan Google" ke
  `/auth/login?next=/lapor`. `next` disimpan di cookie state OAuth bertanda tangan dan disaring `safeNext()`; callback
  mengarahkan ke sana setelah membuat sesi. Superadmin PIN tidak punya email, jadi juga diminta masuk Google.
- Mode nama: `requester_id` NULL, `requester_name` + `requester_contact` dari formulir, `source = 'web'`.
- Nomor tiket `HD-YYMM-NNNN` dihitung dari `max(code)` bulan berjalan di dalam `tx()` (advisory lock), jadi tidak
  bentrok saat kiriman bersamaan.
- `/tiket/<public_token>`: status, ringkasan, dan uraian; tanpa catatan internal. `referrer: no-referrer` supaya token
  tidak bocor lewat header Referer.
- `/kb`, `/kb/<id>`: hanya `kb_articles.published`; isi artikel dirender sebagai teks (`white-space: pre-line`), bukan
  HTML.

**Email** (`src/lib/mail.ts`, halaman `admin/email`, handler `'/admin/email'`)
- Pengaturan di tabel `settings`: `mail_enabled`, `mail_notify_ticket`, `mail_provider`, `mail_host`, `mail_port`,
  `mail_security` (`starttls`/`ssl`/`none`), `mail_user`, `mail_pass`, `mail_api_key`, `mail_from_email`,
  `mail_from_name`, `mail_reply_to`, `mail_notify_team`, `mail_team_extra` (daftar dipisah koma), `mail_notify_status`. Password/API Key
  kosong saat simpan = nilai lama dipertahankan.
- Transport: `MAIL_PRESETS[provider].transport` bernilai `smtp` (nodemailer: `secure` untuk SSL, `requireTLS` untuk
  STARTTLS, batas waktu 15/30 detik) atau `api` (POST JSON ke `https://api.smtp2go.com/v3/email/send` dengan header
  `X-Smtp2go-Api-Key`; URL bisa diganti `SMTP2GO_API_URL` untuk pengujian).
- Nomor tiket: `/lapor/kirim` menyimpan `tickets.requester_email` (akun Google atau kolom formulir). Bila `mailReady()`,
  `after(() => sendTicketMail(...))` mengirim `ticketReceivedMail()`; berhasil = `tickets.mail_sent_at` + log info,
  gagal = log error dengan penyebab dari `smtpError()`.
- Tim IT: `teamRecipients()` = email `users` role `agent` yang aktif + `mail_team_extra`, unik, maks. 50; kosong bila
  email nonaktif/`mail_notify_team=0`. `/lapor/kirim` mengirim **satu** email `ticketNewTeamMail()` ke semuanya lewat
  `after()`, dengan `Mail.replyTo` = email pelapor (menggantikan Reply-To pengaturan).

**Menu Tiket** (`src/lib/tickets.ts`, halaman `admin/tickets/list.tsx` + `admin/tickets/[id]`, handler `'/admin/tickets'`)
- Lima URL menu (`/admin/tickets`, `-new`, `-progress`, `-waiting`, `-done`) adalah halaman tipis yang memanggil
  `TicketListPage({ view })`. `TICKET_VIEWS[view].statuses` menentukan filter status ('done' = resolved + closed).
  Filter lain dari query string: `q`, `category`, `priority` (`none` = NULL), `assignee` (`me`, `none`, id), `sort`.
- Target selesai = `created_at + priorities.resolve_hours`; `overdue` hanya untuk status aktif.
- Detail: timeline = `ticket_comments` (internal / untuk pelapor) + `ticket_events` (kind `status`/`assignee`/
  `priority`, nilai lama/baru disimpan sebagai teks: kode status atau nama saat itu), diurutkan waktu.
- Simpan: form `action=update` (atau `take` = tugaskan ke diri sendiri + Baru→Diproses) → `updateTicket()` di `tx()`
  dengan `SELECT ... FOR UPDATE`. Tolak bila `version` beda (`TicketConflict`), status baru `waiting` tanpa pesan,
  atau tidak ada perubahan. Gagal → flash + `setReopen({ modal: 'ticket', data })` untuk mengisi ulang form.
- Email status: `ticketStatusMail()`; Reply-To = email sesi Tim IT (superadmin PIN: Reply-To pengaturan). Halaman
  publik memakai `publicTimeline(token)` (status + komentar non-internal; penulis PIN tampil sebagai "Tim IT").

**Pengguna & Peran** (`admin/users/page.tsx`, handler `'/admin/users'`)
- Tambah/ubah email (harus domain sekolah bila domain diatur), peran Tim IT/Pelapor, dan `toggle` aktif.

**Log** (`log.ts`, `/admin/logs`)
- `logEvent` menulis ke `app_logs`. Sumbernya ada di `LOG_SOURCES`.
- Peringatan error di Dashboard hanya menghitung yang lebih baru dari `settings.log_seen_at` (tombol "Tutup" /
  "Tandai sudah dibaca").
- "Kosongkan log" khusus superadmin.

**Backup** (`backup.ts`, `drive.ts`)
- Backup dibuat dengan `pg_dump -Fc`. Restore memakai `pg_restore | psql` dalam satu transaksi, lalu `migrate()`.
  `app_logs` server dipertahankan, dan backup "sebelum-restore" dibuat dulu.
- Google Drive memakai OAuth terpisah (`/auth/drive`). Jadwalnya ada di `settings.drive_*` dan dijalankan oleh
  `/api/cron/drive`.

**Tema** (`theme.ts`)
- Pilihan: `modern` (bawaan), `compact`, `dark`, `auto`.
- `<html data-theme="modern">` selalu ada. Atribut tambahan:
  - `data-bs-theme="dark"` untuk gelap;
  - `data-color="auto"` + skrip inline di head + listener `matchMedia` di `ipeka.js` untuk otomatis;
  - `data-density="compact"` untuk kompak.

**Alamat dan SSL** (`ssl.ts`, `deploy/ithelp-domain.sh`)
- Aplikasi (user `ithelp`) tidak punya akses root, jadi permintaan ditulis ke `/var/lib/ithelp/ssl-request`. Root
  memvalidasi ulang isinya, lalu menjalankan `ithelp-domain`.
- **Mode SSL:**

  | Mode | Perilaku |
  |---|---|
  | Let's Encrypt | Domain dan/atau IP publik. Sertifikat IP berlaku ±6 hari (profil shortlived; Certbot ≥ 5.4 dari pip di `/opt/certbot`) |
  | Reverse proxy | `--proxy`, `SSL_MODE=proxy`: tanpa certbot; `APP_URL=https://domain`; nginx default_server + real_ip; timer certbot dimatikan |
  | Tanpa HTTPS | `--no-ssl` |

- Template nginx: `deploy/nginx.conf` (HTTP; placeholder `@SERVER_NAME@ @PORT@ @DEFAULT@ @REALIP@`) dan
  `deploy/nginx-ssl.conf`. **Setiap placeholder baru harus disubstitusi di `ithelp-domain.sh` render() DAN di
  `install.sh`.**

## 6. Pengujian yang sudah terbukti efektif

- `npx vitest run`: unit test (menu per peran, `safeNext`/token formulir/`cleanMultiline`, email: preset/galat/escape, ikon Remix, tema, util).
- **Server dev** (port 3200, DB `ithelp_dev`) + playwright headless:
  - `/setup` dengan token, lalu menyisir semua tautan menu sambil menangkap `pageerror` dan HTTP 5xx;
  - sesi palsu Tim IT/Pelapor (lihat CLAUDE.md) untuk menguji menu, pengalihan `/denied`, dan POST yang ditolak;
  - screenshot tema modern dan gelap, desktop dan 390px.
- Skrip bash root diuji di sandbox (path dialihkan, `systemctl` / `nginx` / `curl` / `certbot` di-stub).

## 7. Riwayat keputusan penting

| Versi | Keputusan |
|---|---|
| v0.12.1 | `noNul()` di `str`/`readParams`/`formObject` (NUL → 500 di pencarian), `readPeriod` pakai `isDate()`, `logFilter` pakai `own()`/`str()` |
| v0.12.0 | Halaman publik & login ikut `refresh.css`: beranda pola help center (hero navy + cari solusi, kartu "Cara kerjanya" + CTA kuning), menu aktif garis kuning, footer navy; panel merek login dengan poin fitur dan form berkartu |
| v0.11.0 | Tampilan baru `refresh.css` (sidebar navy + aksen kuning IPEKA, topbar avatar, `TicketBadge`/`PriorityBadge` soft, tabel tiket jadi kartu di ponsel, fokus keyboard) |
| v0.10.2 | Tautan Tiket Saya setelah login Google: `src/lib/next.ts` (`safeNext` + `/admin/my-tickets`), `requireStaff(path, back)`, `?next=` di halaman login |
| v0.10.1 | Perbaikan review: `fitCookie` + draf sessionStorage (`form[data-draft]`), `int()` dibatasi rentang integer, `own()` untuk semua cek kunci objek |
| v0.10.0 | Tiket Saya pelapor (`my-tickets.ts`, penilaian `tickets.rating`/`rating_note`/`rated_at`, email balasan ke petugas, tautan tiket lama saat login Google) |
| v0.9.0 | Tim IT (`team.ts`, `users.available`, penugasan otomatis per kategori), Laporan (`reports.ts`, ekspor CSV `/reports/export`), kelola Basis Pengetahuan (`kb-admin.ts`) |
| v0.8.0 | Buat Tiket staf (`/admin/new-ticket`, `tickets.channel`, `createTicket` menerima status/prioritas/petugas); email job dipindah ke `notify.ts` |
| v0.7.0 | Pengaturan > Kategori (`/admin/categories`, PIN): ikon dari `CATEGORY_ICONS`, nonaktif = disembunyikan dari formulir publik (`formOptions` memfilter `active`), minimal satu aktif |
| v0.6.0 | Menu Master Data dihapus; Pengaturan > Jenjang (`/admin/levels`, PIN) |
| v0.5.0 | Menu Tiket (daftar per status, detail, tindak lanjut, riwayat `ticket_events`, cek versi) + email perubahan status ke pelapor + Perkembangan di halaman status publik |
| v0.4.0 | Pemberitahuan tiket baru ke Tim IT (Tim IT aktif + alamat tambahan, Reply-To pelapor) |
| v0.3.0 | Email nomor tiket ke pelapor; SMTP dengan preset penyedia + SMTP2GO API (untuk VPS yang memblokir port SMTP); dikirim lewat `after()` |
| v0.2.0 | Halaman publik: tiket wajib login Google bila sudah diatur, nama pelapor bila belum; tautan status rahasia; KB publik |
| v0.1.0 | Kerangka dari ITinv v2.17.1. Peran Superadmin (PIN) / Tim IT / Pelapor; pelapor dibuat otomatis dari domain sekolah. Port internal 3001 supaya bisa berdampingan dengan ITinv. Inventaris, Trash, impor CSV, dan halaman cetak tidak dibawa |
