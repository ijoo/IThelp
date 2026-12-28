# Changelog

Semua perubahan IThelp (IT Helpdesk). Format: `## X.Y.Z — YYYY-MM-DD`, terbaru di atas.

## 0.12.1 — 2026-12-28

Perbaikan hasil review kode.

- **Karakter NUL di isian membuat error 500.** Mengetik/menempel karakter NUL (`%00`) di kotak cari Tiket, Basis
  Pengetahuan (panel dan halaman publik `/kb`, bisa tanpa login), Tiket Saya, Log, dan ekspor Log membuat halaman
  error, karena PostgreSQL menolak karakter itu. Kini NUL dibuang di semua pembaca isian (URL dan form), jadi juga
  tidak bisa masuk ke judul/uraian tiket.
- **Laporan dengan tanggal yang tidak ada membuat error 500.** Periode khusus seperti `2026-02-30` atau `2026-13-45`
  (dari URL yang diketik/diubah) di Laporan dan Unduh CSV kini jatuh ke periode bawaan (30 hari terakhir).
- Filter level di Log tidak lagi menerima nama bawaan objek (`?level=constructor`).
- Tes baru untuk ketiga hal di atas.

## 0.12.0 — 2026-12-27

Halaman publik dan login didesain ulang (panduan ui-ux-pro-max, pola *help center*) dengan bahasa visual yang sama
seperti panel v0.11: navy IPEKA dan aksen kuning.

- **Beranda:** hero navy bertepi kuning. Pencarian solusi kini jadi aksi utama di hero (kotak cari besar), dan langkah
  "Cara kerjanya" pindah ke kartu di sampingnya bersama tombol **Buat Tiket** kuning. Kategori dan artikel Basis
  Pengetahuan memakai kartu baru dengan sorotan biru saat kursor lewat.
- **Header publik:** menu aktif ditandai garis kuning di tepi bawah header. **Footer** navy.
- **Halaman isi** (Buat Tiket, Basis Pengetahuan): judul dengan garis kuning, pilihan kategori dan tombol kirim lebih
  besar (min. 40–48px).
- **Login:** panel merek navy dengan garis kuning dan tiga poin singkat isi aplikasi; formulir di dalam kartu; tombol
  Google 48px.
- Perbaikan: di ponsel judul halaman isi publik menempel ke header (jarak atas hilang); di tema gelap angka langkah 1–3
  tidak terbaca dan garis kiri "atau masuk dengan PIN admin" terlalu terang.
- Kontras semua warna baru diuji ≥ 4,5:1; fokus keyboard terlihat di semua elemen beranda.

## 0.11.1 — 2026-12-27

- `.impeccable/` (pengaturan lokal alat pemeriksa desain) dimasukkan ke `.gitignore`. Tidak ada perubahan pada aplikasi.

## 0.11.0 — 2026-12-27

Tampilan baru panel (dirancang dengan panduan ui-ux-pro-max: pola *app shell*, gaya minimal/Swiss), tetap dengan warna
sekolah IPEKA: biru #034EA2, navy #102245, kuning #FFCB05, sky #2EA3DC, oranye #E96E24.

- **Sidebar** navy IPEKA dengan garis kuning di bawah nama aplikasi dan penanda kuning pada menu aktif; submenu bergaris
  panduan.
- **Topbar** putih bergaris tipis dengan avatar inisial, email/peran, dan versi (teks peran kini 12px, sebelumnya 9px).
- **Status tiket** berupa label berwarna lembut + titik, **prioritas** berupa titik warna + nama (Tinggi = oranye IPEKA,
  Darurat = merah). Semua pasangan warna diuji kontras ≥ 4,5:1, terang maupun gelap.
- **Daftar tiket:** nomor tiket tebal tanpa garis bawah, judul tanpa garis bawah, sorotan baris saat kursor lewat. Di
  ponsel setiap tiket tampil sebagai kartu (nomor + status, judul, prioritas + waktu) tanpa perlu geser ke samping.
- **Tab** (status tiket, Pengguna) menjadi kontrol bersegmen; kartu berbingkai tipis radius 12px; tombol dan isian
  setinggi 40px; isian berlatar putih.
- Cincin fokus keyboard terlihat di semua elemen; animasi dimatikan bila perangkat meminta (*reduce motion*).
- Tema Modern, Kompak, Gelap, dan Otomatis tetap berlaku. Semua gaya baru ada di satu file
  `public/assets/css/refresh.css`; lepas `<link>`-nya di `src/components/head.tsx` untuk kembali ke tampilan lama.

## 0.10.2 — 2026-12-26

- **Tautan Tiket Saya kembali tepat ke tiketnya setelah login Google.** Sebelumnya pelapor yang mengklik "Tiket Saya"
  di halaman status tiket (atau membuka `/admin/my-tickets/<nomor>` tanpa login) berakhir di Beranda dan harus
  mencari tiketnya sendiri.
  - Halaman status tiket: bila belum login, tautan langsung ke login Google dengan tujuan tiket itu.
  - Halaman Tiket Saya tanpa login → halaman login membawa `?next=`, tombol "Masuk dengan Google" meneruskannya.
    Halaman login yang dibuka saat sudah login langsung ke tujuan itu.
  - Tim IT/superadmin yang membuka tautan Tiket Saya pelapor diarahkan ke detail tiket staf yang sama.
  - `safeNext()` dipindah ke `src/lib/next.ts` dan kini juga menerima `/admin/my-tickets` dan `/admin/my-tickets/<angka>`
    (tetap menolak URL luar dan halaman lain).
- Diuji end-to-end di dev dengan peniru Google OAuth, termasuk penautan tiket lama saat pelapor pertama kali login.

## 0.10.1 — 2026-12-26

Perbaikan hasil review kode.

- **Isian panjang tidak hilang lagi saat kiriman ditolak.** Cookie pengisi ulang form dibuang browser bila lebih dari
  ±4 KB, sehingga uraian tiket sekitar 2.000 karakter (batasnya 4.000) ikut hilang seluruhnya bila formulir ditolak
  (mis. token kedaluwarsa atau tiket baru saja diubah orang lain). Sekarang cookie dipotong supaya selalu muat
  (`fitCookie`), dan isi utuh textarea dipulihkan dari sessionStorage (`form[data-draft]` di `forms.js`). Berlaku di
  `/lapor`, Buat Tiket, detail tiket Tim IT, dan Tiket Saya.
- **Halaman error 500 dari URL/isian asal-asalan**:
  - id di luar rentang integer (mis. `/admin/tickets/99999999999`, `/kb/99999999999`, filter kategori): sekarang 404 /
    diabaikan (`int()` mengembalikan 0);
  - nama bawaan objek JavaScript (`?sort=constructor`, `?preset=toString`, status `constructor` di form tiket,
    saluran/penyedia email): pengecekan `x in OBJEK` diganti `own()`.
- **Formulir `/lapor`:** pelapor yang sedang login kini selalu dicek token CSRF sesinya, juga saat Login Google belum
  diatur (mode nama).
- Nomor tiket: urutan nomor terakhir memakai panjang teks dulu, supaya nomor ke-10.000 dalam sebulan tidak bentrok.
- Deskripsi peran Tim IT tidak lagi menyebut menu Master Data (sudah dihapus sejak 0.6.0).
- Tes baru `tests/input.test.ts`.

## 0.10.0 — 2026-12-26

Menu **Tiket Saya** untuk pelapor. Semua menu kini sudah berisi.

- **Daftar tiket saya:** tab Semua / Aktif / Perlu jawaban saya / Selesai, pencarian nomor atau judul. Tiket yang
  menunggu jawaban atau perlu konfirmasi tampil paling atas dengan penanda kuning. Pemberitahuan bila ada tiket yang
  menunggu jawaban.
- **Detail tiket:** uraian, rincian, dan percakapan dengan Tim IT (catatan internal tidak pernah tampil).
- **Balas Tim IT:** tiket "Menunggu pelapor" otomatis kembali ke Diproses (atau Baru bila belum ada petugas).
- **Tiket Selesai:** "Ya, sudah beres" dengan penilaian 1–5 bintang dan komentar (tiket menjadi Ditutup), atau
  "Masih bermasalah" untuk membuka lagi tiket dengan penjelasan.
- **Tiket Ditutup** oleh Tim IT yang belum dinilai bisa dinilai.
- Bila tiket baru saja diubah Tim IT saat pelapor mengirim, kiriman ditolak dengan pesan yang jelas dan isi pesan tetap.
- **Email ke petugas** (atau Tim IT bila belum ada petugas) untuk balasan, buka lagi, konfirmasi, dan penilaian;
  Reply-To = pelapor. Mengikuti pengaturan "Beri tahu Tim IT".
- **Tim IT:** pesan pelapor diberi tanda "Dari pelapor" di detail tiket, dan penilaian pelapor tampil di samping.
- **Laporan:** angka utama "Penilaian pelapor" (rata-rata per periode); CSV menambah kolom nilai dan komentar.
- **Beranda pelapor:** tiket terakhir bisa diklik dan kartu status menuju tab yang sesuai.
- **Halaman status publik:** tautan ke Tiket Saya untuk menjawab atau mengonfirmasi (bila tiket milik akun pelapor).
- **Login Google:** tiket lama dengan email yang sama (mis. dicatat Tim IT lewat telepon) ditautkan ke akun pelapor.
- **Database:** migrasi `008_ticket_rating` (`tickets.rating_note`, `tickets.rated_at`).

## 0.9.0 — 2026-12-26

Menu **Tim IT**, **Laporan**, dan **Basis Pengetahuan** sudah berisi.

**Tim IT**
- Ringkasan: petugas aktif, tiket aktif, belum ditugaskan (dan yang lewat target), selesai 7 hari.
- Beban kerja per petugas: tiket aktif (baru/diproses/menunggu), lewat target, selesai 7 dan 30 hari, rata-rata
  waktu selesai, kategori yang dipegang. Nama dan angka menuju daftar tiket petugas itu.
- Status **Tersedia/Cuti** per petugas.
- **Penugasan otomatis per kategori:** tiket baru dari formulir publik langsung ditugaskan ke petugas kategori itu
  (status tetap Baru, riwayat "Penugasan otomatis"). Petugas yang cuti atau nonaktif dilewati.

**Laporan**
- Periode siap pakai (7/30/90 hari, bulan ini, bulan lalu, tahun ini) atau tanggal sendiri.
- Angka utama: tiket masuk, selesai, rata-rata tanggapan pertama, rata-rata penyelesaian, persentase selesai tepat
  target (SLA).
- Grafik tiket masuk per hari (per minggu/bulan untuk periode panjang), dengan keterangan saat kursor diarahkan dan
  versi tabel.
- Rincian per kategori, petugas, jenjang, prioritas (termasuk ketepatan target), dan asal tiket.
- **Unduh CSV** semua tiket periode itu (aman untuk Excel).

**Basis Pengetahuan**
- Daftar artikel dengan tab Semua/Terbit/Draf, pencarian, dan filter kategori.
- Tulis/ubah artikel (judul, kategori, isi teks), terbitkan atau sembunyikan, hapus. Artikel minimal 20 karakter
  sebelum terbit. Bila simpan ditolak, isi artikel tidak hilang.
- Artikel terbit tampil di halaman publik `/kb`. Perubahan tercatat di Log (sumber Basis Pengetahuan).

**Lainnya**
- **Database:** migrasi `007_team` (`users.available`).
- README: paragraf email yang salah tempat dirapikan.

## 0.8.0 — 2026-12-26

**Tiket > Buat Tiket**: Tim IT mencatat tiket atas nama pelapor.

- Untuk laporan yang masuk lewat **telepon, WhatsApp, datang langsung, email**, atau saluran lain ("Diterima lewat"
  wajib dipilih).
- **Pelapor:** nama (wajib), email, No. HP/WA, jenjang. Email bisa dipilih dari pengguna terdaftar dan mengisi nama
  otomatis; tiket lalu ikut tercatat milik akun itu.
- **Masalah:** judul, kategori, lokasi, uraian (opsional untuk tiket yang dicatat Tim IT).
- **Penanganan langsung:** status awal Baru / Diproses / Selesai (mis. sudah dibantu lewat telepon), prioritas, dan
  petugas (bawaan: diri sendiri; wajib untuk Diproses).
- **Pemberitahuan:** kirim nomor tiket ke email pelapor (bawaan aktif bila email diatur), dan opsional beri tahu Tim IT
  lain lewat email.
- Setelah dibuat, langsung ke halaman detail tiket. Riwayat menampilkan "Agus mencatat tiket atas nama ... (lewat
  WhatsApp)"; kartu Pelapor menampilkan salurannya.
- Gagal validasi: isian tetap terisi dan pesan galat tampil.
- **Database:** migrasi `006_ticket_channel` (`tickets.channel`).
- Internal: pengiriman email tiket (nomor tiket, Tim IT, perubahan status) dipindah ke `src/lib/notify.ts`.

## 0.7.0 — 2026-12-26

**Pengaturan > Kategori** (khusus superadmin): kelola kategori masalah yang dipilih pelapor di formulir tiket.

- Tambah kategori dan ubah nama, **ikon** (dipilih dari 31 ikon siap pakai: komputer, Wi-Fi, printer, proyektor,
  CCTV, akun, dll.), dan urutan tampil.
- **Nonaktifkan** kategori: tidak tampil lagi di formulir `/lapor`, beranda publik, dan Basis Pengetahuan, tetapi
  tiket lama tetap memakai kategori itu. Bisa diaktifkan lagi kapan saja.
- **Hapus** hanya untuk kategori yang belum dipakai tiket/artikel.
- Kategori aktif terakhir tidak bisa dinonaktifkan atau dihapus, karena pelapor wajib memilih kategori.
- Nama tidak boleh dobel; tabel menampilkan jumlah tiket, tiket aktif, dan artikel per kategori. Perubahan dicatat
  di Log.

## 0.6.0 — 2026-12-26

**Menu Master Data dihapus; Jenjang pindah ke Pengaturan.**

- Grup menu **Master Data** (Kategori, Prioritas & SLA, Lokasi / Ruangan, Jenjang) dihapus. Keempatnya sebelumnya
  hanya halaman *Segera hadir*. Kategori, prioritas, dan lokasi tetap memakai nilai yang sudah ada di database.
- Menu baru **Pengaturan > Jenjang** (khusus superadmin):
  - tambah jenjang, ubah nama dan urutan (angka kecil tampil lebih dulu di formulir tiket);
  - hapus jenjang yang belum dipakai tiket/pengguna; yang sudah dipakai cukup diganti namanya;
  - nama tidak boleh dobel (tanpa membedakan huruf besar/kecil); jumlah tiket dan tiket aktif per jenjang.
- Perubahan jenjang langsung terlihat di pilihan "Jenjang" pada formulir `/lapor`, dan dicatat di Log.
- Tautan "Prioritas & SLA" di kartu Dashboard dihapus (halamannya sudah tidak ada).

## 0.5.0 — 2026-12-26

**Menu Tiket untuk Tim IT** dan **email ke pelapor saat status tiket berubah**.

- **Daftar tiket**: Semua Tiket, Baru, Diproses, Menunggu Pelapor, Selesai (Selesai + Ditutup), dengan tab berisi
  jumlah tiket per status.
  - Cari nomor tiket, judul, atau pelapor. Filter kategori, prioritas (termasuk "Belum diatur"), dan petugas ("Tiket
    saya", "Belum ditugaskan"). Urutkan per nomor, prioritas, atau waktu.
  - Tiket yang lewat target selesai (SLA prioritas) ditandai merah.
- **Detail tiket** `/admin/tickets/<id>`:
  - uraian, data pelapor (email, telepon, tautan WhatsApp), target selesai, tanggapan pertama;
  - **Riwayat & percakapan**: perubahan status, petugas, dan prioritas, pesan untuk pelapor, catatan internal;
  - **Tindak lanjut**: status, prioritas, petugas, pesan untuk pelapor, catatan internal (hanya Tim IT);
  - **Ambil tiket**: menugaskan ke diri sendiri, dan tiket Baru menjadi Diproses;
  - status "Menunggu pelapor" wajib disertai pesan untuk pelapor;
  - bila dua petugas mengubah tiket bersamaan, simpanan kedua ditolak supaya tidak saling menimpa; pesan dan
    catatan yang sudah diketik tidak hilang.
- **Email perubahan status**: saat status berubah, pelapor yang mencantumkan email menerima email berisi status
  baru, penjelasan singkat, pesan Tim IT, petugas, dan tautan halaman status. Reply-To = email petugas yang mengubah,
  jadi balasan pelapor langsung sampai ke petugas. Bisa dilewati per perubahan (centang di halaman tiket) atau
  dimatikan di Pengaturan > Email ("Kirim email ke pelapor saat status tiket berubah").
- **Halaman status publik** `/tiket/...` menampilkan **Perkembangan**: perubahan status dan pesan Tim IT. Catatan
  internal tidak pernah tampil. Saat Menunggu pelapor, pesan terakhir Tim IT ditampilkan di kotak peringatan.
- Dashboard: tiket di "Perlu ditangani" bisa diklik ke detail.
- Waktu layanan dicatat: tanggapan pertama, selesai, ditutup (dikosongkan lagi bila tiket dibuka kembali).
- **Database:** migrasi `005_ticket_events` (`ticket_events`, `ticket_comments.author_email`, `tickets.version`).

## 0.4.0 — 2026-12-26

**Email pemberitahuan tiket baru ke Tim IT.**

- Pilihan baru di **Pengaturan > Email**: "Beri tahu Tim IT setiap ada tiket baru" (bawaan aktif, berlaku bila email
  diaktifkan).
- **Penerima:** semua pengguna Tim IT yang aktif di Pengguna & Peran, ditambah **alamat tambahan** (maks. 10,
  dipisah koma), misalnya kotak surat bersama. Alamat yang dobel dikirim sekali; akun nonaktif tidak ikut.
- **Isi email:** nomor tiket, judul, pelapor (akun Google/tanpa login), email, No. HP/WA, kategori, lokasi,
  jenjang, waktu kirim, uraian lengkap, tombol **Buka Dashboard**, dan tautan halaman status.
- **Reply-To** diisi email pelapor (bila ada), jadi Tim IT cukup membalas email untuk menghubungi pelapor.
- Dikirim di latar belakang seperti email ke pelapor. Hasilnya (beserta daftar penerima) tercatat di Log sumber Email.
- Kotak status halaman Email kini merangkum kedua pengiriman dan jumlah penerima Tim IT.

## 0.3.0 — 2026-12-26

**Email nomor tiket ke pelapor**, diatur di menu baru **Pengaturan > Email** (khusus superadmin).

- Setelah tiket dikirim dari `/lapor`, sistem mengirim email berisi nomor tiket, judul, kategori, dan tombol
  "Lihat status tiket" (tautan `/tiket/...`). Tujuannya:
  - email akun Google pelapor bila login;
  - kolom **Email** di formulir bila Login Google belum diatur. Kolom Email dan **No. HP / WA** sekarang terpisah.
- Email dikirim di latar belakang setelah halaman tiket tampil, jadi pelapor tidak menunggu server email. Hasilnya
  (berhasil/gagal beserta penyebab) tercatat di Log sumber **Email**, dan kolom `mail_sent_at` tiket diisi bila
  berhasil.
- **Penyedia siap pakai** (memilih salah satu mengisi host/port/keamanan, dengan petunjuk singkat):
  - SMTP2GO (SMTP), dan **SMTP2GO (API HTTPS)** untuk VPS yang memblokir port SMTP;
  - Gmail / Google Workspace, Microsoft 365 / Outlook, Brevo, Mailgun, SendGrid, Amazon SES, Zoho Mail;
  - SMTP lain.
- Pengaturan: keamanan STARTTLS / SSL / tanpa enkripsi, username, password atau API Key, email dan nama pengirim,
  Reply-To, dan sakelar aktif. Password dan API Key tidak pernah ditampilkan lagi; kosongkan bila tidak diganti.
- **Kirim email uji**, dan daftar 5 pengiriman terakhir. Galat diterjemahkan ke penyebab yang jelas, misalnya login
  ditolak (App Password), port diblokir, atau port tidak cocok dengan SSL/STARTTLS.
- Subjek email dibuat satu baris (mencegah header injection) dan isi HTML di-escape.
- **Database:** migrasi `004_ticket_email` (`tickets.requester_email`, `tickets.mail_sent_at`).
- Dependensi baru: `nodemailer`.

## 0.2.0 — 2026-12-26

**Halaman publik**: pelapor bisa membuat tiket dan membaca Basis Pengetahuan tanpa membuka panel.

- **Halaman depan `/`** (sebelumnya langsung ke login): ajakan Buat Tiket, pencarian solusi, pilihan jenis masalah,
  cara kerja, dan artikel terbaru.
- **Buat Tiket `/lapor`**: judul, kategori, lokasi/ruangan, jenjang, dan uraian.
  - Login Google **sudah** diatur: pelapor wajib masuk dengan akun Google sekolah dulu, lalu kembali otomatis ke
    formulir. Nama dan email diambil dari akun.
  - Login Google **belum** diatur: pelapor mengisi **nama pelapor** (wajib) dan email/no. HP (opsional).
  - Isian tetap tersimpan bila ada yang salah.
- **Status tiket `/tiket/<tautan>`**: setelah kirim, pelapor mendapat nomor tiket (`HD-YYMM-NNNN`) dan tautan rahasia
  untuk memantau status (Diterima → Diproses → Selesai), dengan tombol Salin tautan.
- **Basis Pengetahuan publik `/kb`**: daftar artikel yang terbit, pencarian, filter kategori, dan halaman artikel.
- **Perlindungan formulir publik:** cek asal request, token formulir bertanda tangan (berlaku 4 jam), kolom jebakan
  bot, dan batas 5 tiket per 15 menit per IP (10 per akun bila login). Hanya kiriman yang berhasil yang dihitung.
- Tiket baru tercatat di Log (sumber Tiket) dan langsung muncul di Dashboard Tim IT ("Perlu ditangani").
- Menu pelapor Buat Tiket dan Basis Pengetahuan kini membuka halaman publik. Halaman login punya tautan kembali ke
  halaman depan.
- Login Google mendukung kembali ke halaman publik setelah masuk (`/auth/login?next=/lapor`); tujuan dibatasi ke
  halaman publik IThelp.
- **Database:** migrasi `003_public_ticket` (kolom kontak, lokasi teks, sumber, dan token tautan tiket; tabel
  `rate_limits`).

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
