# IThelp — IT Helpdesk Sekolah

Aplikasi **IT Helpdesk** IPEKA: guru dan staf menyampaikan keluhan atau masalah IT (perangkat, aplikasi, jaringan,
akun), lalu **Tim IT** menindaklanjutinya sampai selesai. Stack, installer, dan updater sama dengan ITinv
(Inventory IT): **Next.js + PostgreSQL**, dipasang di VPS baru dengan satu perintah.

**Status v0.10.0.** Halaman publik sudah jalan: pelapor membuat tiket dan membaca Basis Pengetahuan. Login, peran,
dashboard, pengaturan sistem, backup, installer, dan updater juga sudah jalan. Semua menu sudah jalan: Tiket (termasuk Buat Tiket atas nama
pelapor), Tim IT, Laporan, Basis Pengetahuan, dan Tiket Saya untuk pelapor.

**Halaman publik** (tanpa membuka panel):

| Alamat | Isi |
|---|---|
| `/` | Halaman depan: Buat Tiket, cari solusi, jenis masalah, artikel terbaru |
| `/lapor` | Formulir tiket. Login Google **sudah** diatur: wajib masuk dengan akun Google sekolah dulu. **Belum** diatur: pelapor mengisi nama (dan email/no. HP opsional) |
| `/tiket/<tautan>` | Status tiket. Tautan rahasia diberikan setelah tiket terkirim; simpan untuk memantau |
| `/kb`, `/kb/<id>` | Basis Pengetahuan: artikel yang terbit, pencarian, filter kategori |

Formulir publik dilindungi cek asal request, token formulir (4 jam), kolom jebakan bot, dan batas 5 tiket per 15
menit per IP (10 per akun Google).

## Email nomor tiket

Atur di **Pengaturan > Email** (login PIN):
1. Pilih penyedia. Pilihannya SMTP2GO (SMTP atau API HTTPS), Gmail/Workspace, Microsoft 365, Brevo, Mailgun,
   SendGrid, Amazon SES, Zoho, atau SMTP lain.
2. Isi username/password (atau API Key SMTP2GO) dan email pengirim yang sudah diverifikasi di penyedia.
3. Simpan, lalu **Kirim email uji**.
4. Centang **Aktifkan email**.

Setelah aktif, pelapor menerima email berisi nomor tiket dan tautan status setiap kali mengirim tiket. Tim IT juga
menerima pemberitahuan tiket baru (semua Tim IT aktif + alamat tambahan, bisa dimatikan); balas email itu untuk
menghubungi pelapor langsung. Saat Tim IT mengubah status tiket, pelapor juga menerima email berisi status baru dan
pesan Tim IT. Email pelapor dikirim ke akun Google pelapor, atau ke kolom Email di formulir bila Login Google
belum diatur. Hasil setiap pengiriman ada
di Pengaturan > Log (sumber Email).

Bila koneksi ke server SMTP gagal, penyedia VPS mungkin memblokir port SMTP. Coba port 2525 (SMTP2GO), atau pilih
**SMTP2GO (API HTTPS)**, yang memakai port 443. Password dan API Key disimpan di database, jadi ikut di file backup.

## Menangani tiket (Tim IT)

Menu **Tiket** berisi daftar per status (Semua, Baru, Diproses, Menunggu Pelapor, Selesai) dengan pencarian dan
filter. Buka tiket untuk melihat riwayat, lalu di bagian **Tindak lanjut**:
- ubah status, prioritas, dan petugas, atau tekan **Ambil tiket**;
- tulis **pesan untuk pelapor** (tampil di halaman status dan email) atau **catatan internal** (hanya Tim IT);
- centang/hapus centang "Kirim email ke pelapor" untuk perubahan status itu.

Prioritas menentukan target selesai (SLA); tiket yang lewat target ditandai merah.

Laporan lewat telepon, WhatsApp, atau datang langsung dicatat di **Tiket > Buat Tiket**: isi pelapor, saluran,
masalah, lalu langsung tentukan status awal, prioritas, dan petugas.

## Tiket Saya (pelapor)

Pelapor yang masuk dengan akun Google melihat semua tiketnya di **Tiket Saya**:
- membalas pertanyaan Tim IT (tiket "Menunggu pelapor" otomatis kembali ke Diproses);
- untuk tiket **Selesai**: konfirmasi beres dengan penilaian 1–5 bintang (tiket jadi Ditutup), atau **Buka lagi** bila
  masih bermasalah;
- menilai tiket yang ditutup Tim IT.

Petugas tiket (atau semua Tim IT bila belum ada petugas) menerima email setiap ada balasan, buka lagi, atau
penilaian. Tiket yang dicatat dengan email pelapor sebelum akunnya ada ikut tampil setelah ia masuk dengan Google.
Rata-rata penilaian tampil di Laporan.

Tautan **Tiket Saya** di halaman status tiket (`/tiket/...`) dan tautan langsung `/admin/my-tickets/<nomor>` membawa
pelapor ke login Google lalu kembali tepat ke tiket itu. Tim IT yang membuka tautan yang sama diarahkan ke detail
tiket di menu Tiket.

## Tim IT, Laporan, dan Basis Pengetahuan

- **Tim IT:** beban kerja tiap petugas (tiket aktif, lewat target, selesai 7/30 hari, rata-rata waktu selesai) dan
  tombol **Tersedia/Cuti**. Di bagian **Penugasan otomatis per kategori**, pilih petugas untuk tiap kategori: tiket
  baru dari formulir publik langsung ditugaskan kepadanya. Petugas yang cuti atau nonaktif dilewati.
- **Laporan:** pilih periode (7/30/90 hari, bulan ini, bulan lalu, tahun ini, atau tanggal sendiri). Isinya tiket
  masuk/selesai, rata-rata waktu tanggapan dan penyelesaian, persentase selesai tepat target, grafik tiket masuk,
  rincian per kategori/petugas/jenjang/prioritas, dan asal tiket. **Unduh CSV** berisi semua tiket periode itu
  (bisa dibuka di Excel).
- **Basis Pengetahuan:** tulis dan ubah artikel solusi/FAQ. Artikel **Terbit** tampil di halaman publik `/kb`;
  **Draf** hanya terlihat Tim IT.

**Menu:**
- **Dashboard**: tiket per status, antrean tanpa petugas, tiket aktif per kategori dan prioritas, beban Tim IT,
  serta kartu server (khusus superadmin).
- **Tiket**: Semua Tiket, Baru, Diproses, Menunggu Pelapor, Selesai, Buat Tiket.
- **Tim IT**, **Laporan**, **Basis Pengetahuan**.
- **Pengaturan** (superadmin): Identitas & SSL, Pengguna & Peran, Kategori, Jenjang, Login Google, Email (SMTP / SMTP2GO API), Backup &
  Restore (lokal + Google Drive), Ganti PIN, Log.
- Pelapor punya menu sendiri: Beranda, Buat Tiket, Tiket Saya, Basis Pengetahuan.

## Pasang di VPS baru

Kebutuhan: VPS **Debian 12/13** atau **Ubuntu 22.04/24.04**, RAM ≥ 1 GB (swap dibuat otomatis bila < 2 GB),
akses root. HTTPS tersedia untuk domain (DNS A record mengarah ke IP VPS) maupun langsung untuk IP publik VPS.

```bash
# dari repo git
curl -fsSL https://raw.githubusercontent.com/ijoo/IThelp/main/install.sh | \
  sudo bash -s -- --repo https://github.com/ijoo/IThelp.git --domain it.sekolah.sch.id

# atau dari folder hasil clone / salinan kode
sudo bash install.sh --domain it.sekolah.sch.id
```

Installer memasang semua yang dibutuhkan: nginx, PostgreSQL, Node.js 24 LTS (NodeSource), Certbot terbaru (pip, `/opt/certbot`), ufw
(SSH + 80 + 443), membuat user sistem `ithelp`, database dengan password acak, `/etc/ithelp/env`, build aplikasi,
service systemd `ithelp`, dan backup harian 23.00. **SSL tidak dipasang otomatis**: situs berjalan lewat HTTP
sampai SSL diaktifkan manual (lihat di bawah).
Aman dijalankan ulang. Opsi lain: `--restore FILE.dump` (pulihkan data, lihat di bawah), `--ssl [--email EMAIL]`
(langsung pasang SSL saat instalasi), `--no-firewall`, `--timezone`, `--port` (bawaan 3001), `--branch`, `--source`, `-y`
(lihat `bash install.sh --help`). Tanpa `--domain`, situs dibuka lewat `http://IP-VPS`.

### SSL untuk domain atau alamat IP (manual)

Setelah setup awal, aktifkan dari **Pengaturan > Identitas & SSL** (login PIN) atau lewat terminal:

| | Domain | Alamat IP |
|---|---|---|
| Perintah | `sudo ithelp-domain it.sekolah.sch.id [EMAIL]` | `sudo ithelp-domain ip [EMAIL]` (IP publik dideteksi) atau `sudo ithelp-domain 203.0.113.10` |
| Masa berlaku | ±90 hari | ±6 hari (profil `shortlived`, aturan Let's Encrypt) |
| Login Google | bisa | tidak bisa (Google menolak IP sebagai redirect URI); login PIN tetap bisa |

Semua ini juga bisa diatur dari web: **Pengaturan > Identitas & SSL** (login PIN) — domain, IP, alamat utama, HTTPS,
perpanjangan otomatis on/off, dan cek & perpanjang sekarang.
Keduanya sekaligus dalam satu sertifikat: `sudo ithelp-domain it.sekolah.sch.id --with-ip` (atau `sudo ithelp-domain 203.0.113.10 it.sekolah.sch.id`). Tanpa SSL: `--no-ssl`.
Certbot dari apt terlalu lama untuk sertifikat IP (butuh ≥ 5.4), jadi installer dan setiap `ithelp-update` memasang
Certbot terbaru lewat pip. Perpanjangan dicek tiap 6 jam oleh `ithelp-certbot.timer`; gagal atau hampir kedaluwarsa
tercatat di Pengaturan > Log (sumber SSL) dan masa berlaku tampil di Dashboard. Cek: `sudo ithelp-domain --status`.
Syarat: port 80 terbuka dari internet (validasi HTTP-01), dan untuk IP: IP publik yang tetap.

**Di belakang reverse proxy** (server di jaringan lokal / IP LAN; domain dan SSL dipasang di aaPanel, Cloudflare,
atau Nginx Proxy Manager yang meneruskan ke server ini): pilih *Lewat reverse proxy* di Pengaturan > Identitas & SSL,
atau `sudo ithelp-domain a.sekolah.sch.id --proxy` (saat instalasi: `--domain a.sekolah.sch.id --proxy`). Server ini
tidak meminta sertifikat sendiri; alamat aplikasi menjadi `https://DOMAIN` (dipakai login Google), nginx menerima
alamat apa pun dari proxy, dan IP pengunjung asli dibaca dari `X-Forwarded-For` proxy di jaringan lokal.
Di aaPanel: Website > Add site (domain) > SSL > Reverse proxy ke `http://IP-LAN-server` dengan *Send domain* `$host`.

Peringatan error di Dashboard bisa ditutup (**Tutup**, atau **Tandai sudah dibaca** di Pengaturan > Log); muncul lagi
hanya bila ada error baru. **Kosongkan log** menghapus semua catatan log.

Di akhir instalasi tercetak alamat **`/setup`** dan **token setup**. Buka alamat itu, masukkan token, lalu isi:
identitas sekolah dan PIN superadmin (6 digit). Kategori, prioritas, dan jenjang bawaan dibuat otomatis; Login
Google dan email Tim IT diatur setelahnya di menu Pengaturan.
Halaman setup tertutup setelah disimpan. Token bisa dilihat lagi: `sudo grep SETUP_TOKEN /etc/ithelp/env`.

## Perintah di server

| Perintah | Fungsi |
|---|---|
| `sudo ithelp-update` | Perbarui ke versi terbaru branch (backup DB → build di folder rilis baru → migrasi → jalankan → cek; gagal = kembali ke versi sebelumnya) |
| `sudo ithelp-update --ref v0.1.0` | Pasang tag / commit tertentu (juga untuk kembali ke versi lama) |
| `sudo ithelp-update --source /path/IThelp` | Perbarui dari folder lokal (tanpa git) |
| `sudo ithelp-backup` | Backup database sekarang (`/var/backups/ithelp`, disimpan 30 hari) |
| `sudo ithelp-restore FILE.dump` | Pulihkan database dari backup (kondisi sekarang dibackup dulu; migrasi otomatis) |
| `sudo ithelp-domain DOMAIN\|ip [EMAIL]` | Pasang / ganti alamat (domain atau IP) + SSL; `--status` untuk cek sertifikat |
| `sudo ithelp-reset-pin` | Atur ulang PIN superadmin bila lupa |
| `journalctl -u ithelp -f` | Log proses aplikasi (lebih rinci; ringkasannya ada di Pengaturan > Log) |
| `systemctl status ithelp` | Status service |

Susunan di server: `/opt/ithelp/releases/<waktu>` (3 rilis terakhir), `/opt/ithelp/app` → rilis aktif,
`/opt/ithelp/repo` (clone git), `/etc/ithelp/env` (rahasia, root:ithelp 0640), `/var/backups/ithelp`
(backup harian/manual + `sebelum-restore/` yang dibuat otomatis).

## Backup, restore, dan pindah / install ulang VPS

Semua data (tiket, percakapan, pengguna, master data, basis pengetahuan, pengaturan, PIN superadmin, login Google) ada di database
PostgreSQL, jadi satu file backup `.dump` sudah cukup untuk memindahkan seluruh aplikasi.

- **Otomatis**: tiap hari 23.00 (zona waktu sekolah) ke `/var/backups/ithelp` (30 hari), plus backup sebelum restore.
- **Google Drive** (opsional): salinan ke Drive sekolah **mingguan** atau **bulanan** (hari/tanggal bisa dipilih),
  atau kapan saja dengan tombol *Backup ke Google Drive sekarang*. Jumlah backup yang disimpan di Drive bisa diatur;
  yang lebih lama dihapus otomatis. Lihat "Backup ke Google Drive" di bawah.
- **Panel admin** (login PIN) → **Pengaturan > Backup & Restore**: buat backup sekarang, unduh file `.dump`, dan
  pulihkan dari file yang diunggah atau dari backup di server. Restore berjalan dalam satu transaksi (gagal = data
  lama utuh), kondisi sebelumnya dibackup dulu, dan migrasi dijalankan otomatis bila backup berasal dari versi lama.
- **Server**: `sudo ithelp-backup`, `sudo ithelp-restore FILE.dump`.

Install ulang / pindah VPS tanpa kehilangan data:

```bash
# 1. Di server lama: Pengaturan > Backup & Restore > Buat backup sekarang > Unduh  (atau ambil /var/backups/ithelp/*.dump)
# 2. Salin ke VPS baru
scp ithelp-20261216-230000.dump root@IP-VPS-BARU:/root/
# 3. Di VPS baru: install sekaligus pulihkan data (setup awal dilewati, login dengan PIN lama)
curl -fsSL https://raw.githubusercontent.com/ijoo/IThelp/main/install.sh | \
  sudo bash -s -- --repo https://github.com/ijoo/IThelp.git --domain it.sekolah.sch.id \
  --restore /root/ithelp-20261216-230000.dump
```

SSL tidak ikut dipindahkan: setelah DNS domain mengarah ke VPS baru, aktifkan lagi di Pengaturan > Identitas & SSL
(isian domain/IP terakhir sudah terisi dari backup).
Bila domain berubah dan login Google dipakai, perbarui Redirect URI di Google Cloud Console (`https://DOMAIN/auth/callback`).

### Backup ke Google Drive

Butuh situs HTTPS dan OAuth client Google yang sama dengan Login Google.

1. Google Cloud Console (project Login Google) → **APIs & Services > Library** → aktifkan **Google Drive API**.
2. **OAuth consent screen > Data access**: tambahkan scope `https://www.googleapis.com/auth/drive.file`
   (aplikasi hanya bisa melihat file yang ia buat sendiri, bukan isi Drive lainnya).
3. Panel admin (login PIN) → **Pengaturan > Backup & Restore** → **Hubungkan Google Drive** → pilih akun.
4. Atur jadwal (mingguan/bulanan) dan jumlah yang disimpan. Backup masuk ke folder "Backup IThelp - <sekolah>".

Jadwal dicek setiap malam oleh timer backup harian. Bila server mati pada hari terjadwal, backup dikejar pada malam
berikutnya. Untuk memulihkan: unduh file dari Drive, lalu unggah di kotak Restore (atau `install.sh --restore`).

## Login Google

1. Pastikan situs sudah HTTPS (`sudo ithelp-domain ...`), atau berada di belakang reverse proxy HTTPS.
2. Google Cloud Console → OAuth consent screen (Internal bila Google Workspace) → Credentials → OAuth client ID
   (Web application). Redirect URI: `https://DOMAIN/auth/callback`.
3. Isi Client ID, Client Secret, dan domain email sekolah di **Pengaturan > Login Google** (login PIN).
4. Daftarkan email Tim IT di **Pengaturan > Pengguna & Peran**. Pelapor tidak perlu didaftarkan.

## Peran pengguna

| Peran | Cara masuk | Akses |
|---|---|---|
| **Superadmin** | PIN | Semua menu, termasuk Pengaturan (Identitas & SSL, Pengguna & Peran, Login Google, Email, Backup & Restore, Ganti PIN, Log). |
| **Tim IT** | Google, email didaftarkan di Pengguna & Peran | Menangani tiket, master data, Tim IT, Laporan, Basis Pengetahuan. Tidak bisa membuka Pengaturan. |
| **Pelapor** | Google, email domain sekolah mana pun | Akun dibuat otomatis saat pertama kali masuk. Hanya Beranda, Buat Tiket, Tiket Saya, Basis Pengetahuan. Selama Login Google belum diatur, siapa pun bisa membuat tiket di `/lapor` dengan mengisi nama. |

- Peran dan status aktif dibaca ulang di setiap request, jadi perubahan di Pengguna & Peran langsung berlaku.
- Pengguna yang **dinonaktifkan** langsung keluar dan tidak bisa masuk lagi sampai diaktifkan.
- Batasan dicek di server (halaman, form, API), bukan hanya dengan menyembunyikan menu.

## Tema tampilan

Pilih di **Pengaturan > Identitas & SSL > Tema tampilan**: **Modern** (bawaan), **Modern Kompak** (jarak lebih
rapat), **Modern Gelap**, dan **Modern Otomatis** (terang/gelap mengikuti perangkat).
Kode: `src/lib/theme.ts`, `public/assets/css/{popup,login,dashboard,refresh,theme-dark,theme-compact}.css`.

Sejak v0.11.0 semua tema memakai tampilan baru (`refresh.css`) dengan warna sekolah IPEKA: sidebar navy dengan penanda
kuning, badge status berwarna lembut, dan daftar tiket berbentuk kartu di ponsel. Sejak v0.12.0 halaman publik dan login
ikut bergaya sama (hero navy dengan pencarian solusi, kartu Buat Tiket kuning). Untuk kembali ke gaya lama panel, lepas
baris `<link ... refresh.css>` di `src/components/head.tsx` lalu rilis ulang; susunan beranda dan login v0.12 hanya
kembali penuh lewat versi sebelumnya (`git revert`).

## Berdampingan dengan ITinv di satu VPS

IThelp memakai nama, folder, database, dan port sendiri (`ithelp`, `/opt/ithelp`, port internal 3001; ITinv 3000),
jadi keduanya bisa terpasang di VPS yang sama. Yang harus dibagi hanya nginx: **satu situs saja** yang bisa menjadi
situs default di `http://IP-VPS`. Bila keduanya ingin aktif, beri masing-masing domain
(`sudo ithelp-domain helpdesk.sekolah.sch.id` dan `sudo itinv-domain it.sekolah.sch.id`).

**Menyalakan ITinv lagi** di VPS yang sedang menjalankan IThelp sebagai situs default:

```bash
sudo ln -s /etc/nginx/sites-available/itinv.conf /etc/nginx/sites-enabled/
sudo rm /etc/nginx/sites-enabled/ithelp.conf        # atau beri IThelp domain sendiri (lihat di atas)
sudo systemctl enable --now itinv itinv-backup.timer itinv-ssl.path
sudo nginx -t && sudo systemctl reload nginx
curl -s http://127.0.0.1/api/health                 # harus versi ITinv
```

Untuk mematikan IThelp: `sudo systemctl disable --now ithelp ithelp-backup.timer ithelp-ssl.path ithelp-certbot.timer`
(database dan backup tetap utuh).

## Development

Satu perintah untuk mesin development baru (Debian/Ubuntu, user biasa dengan sudo):

```bash
sudo apt install -y git && git clone https://github.com/ijoo/IThelp.git ~/IThelp && cd ~/IThelp && bash scripts/dev-setup.sh
```

Skrip membuat DB `ithelp_dev`, `.env.local` (port **3200**), menjalankan migrasi dan build. Lalu:

```bash
(set -a; . ./.env.local; set +a; npx next start -p 3200)   # buka /setup, token ada di .env.local
npx tsc --noEmit && npx vitest run && npm run build
```

Panduan kerja untuk Claude Code ada di `CLAUDE.md`, arsitektur di `docs/ARCHITECTURE.md`.
