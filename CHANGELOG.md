# Changelog

Semua perubahan IThelp (IT Helpdesk). Format: `## X.Y.Z — YYYY-MM-DD`, terbaru di atas.

## 0.1.0 — 2026-12-26

Kerangka awal IT Helpdesk, dibangun dari stack, installer, dan updater ITinv v2.17.1.

- **Stack:** Next.js 16, React 19, TypeScript, PostgreSQL 17, Bootstrap 5.3, Remix Icon, SweetAlert2; tema Modern,
  Kompak, Gelap, Otomatis; branding IPEKA dengan nama aplikasi bawaan "IT Helpdesk".
- **Peran:**
  - Superadmin (PIN);
  - Tim IT (Google, email didaftarkan);
  - Pelapor (Google, email domain sekolah, akun dibuat otomatis saat pertama kali masuk).

  Pembatasan peran dicek di halaman, form, dan API.
- **Menu staf:** Dashboard; Tiket (Semua, Baru, Diproses, Menunggu Pelapor, Selesai, Buat Tiket); Master Data
  (Kategori, Prioritas & SLA, Lokasi / Ruangan, Jenjang); Tim IT; Laporan; Basis Pengetahuan; Pengaturan.
- **Menu pelapor:** Beranda, Buat Tiket, Tiket Saya, Basis Pengetahuan.
- Menu helpdesk menampilkan halaman *Segera hadir* berisi rencana isinya, dan akan diisi per menu.
- **Dashboard:**
  - staf: kartu tiket per status, antrean "Perlu ditangani" (tiket tanpa petugas), tiket aktif per kategori dan
    prioritas, beban Tim IT, kartu server + peringatan Log untuk superadmin;
  - pelapor: sapaan, tombol Buat Tiket, ringkasan dan daftar tiket terakhir.
- **Pengaturan:** Identitas & SSL (Let's Encrypt / reverse proxy / tanpa HTTPS), **Pengguna & Peran** (tambah Tim
  IT, ubah peran, nonaktifkan/aktifkan), Login Google, Backup & Restore (lokal + Google Drive), Ganti PIN, Log.
- **Database:**
  - `001_init` (settings, sessions, login_attempts, users, app_logs);
  - `002_helpdesk` (levels, categories, priorities dengan target SLA, locations, tickets, ticket_comments,
    kb_articles), dengan nilai awal kategori, prioritas, dan jenjang.
- **Server:**
  - `install.sh`, `ithelp-update` (rilis per folder + rollback otomatis), `ithelp-backup`, `-restore`, `-domain`,
    `-reset-pin`;
  - port internal bawaan **3001**, supaya bisa berdampingan dengan ITinv (3000);
  - dev: `scripts/dev-setup.sh` (DB `ithelp_dev`, port 3200).
