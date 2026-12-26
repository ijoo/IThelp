// Peran, status tiket, menu, dan halaman IThelp (IT Helpdesk).

import pkg from '../../package.json';

/** Versi aplikasi: satu sumber, dari package.json (naikkan dengan npm version patch|minor|major). */
export const APP_VERSION: string = pkg.version;

export const PER_PAGE = 50;

/**
 * Peran:
 * - superadmin: login PIN, semua menu termasuk Pengaturan;
 * - agent (Tim IT): email Google yang didaftarkan di Pengaturan > Pengguna & Peran, menangani tiket;
 * - requester (Pelapor): email Google domain sekolah lainnya, dibuat otomatis saat pertama login; hanya tiketnya sendiri.
 */
export type Role = 'superadmin' | 'agent' | 'requester';
export const ROLES: Record<Role, { label: string; desc: string }> = {
  superadmin: { label: 'Superadmin', desc: 'Login PIN: semua menu, termasuk pengaturan sistem.' },
  agent: { label: 'Tim IT', desc: 'Menangani tiket: menerima, menugaskan, menanggapi, dan menyelesaikan; mengelola master data dan basis pengetahuan.' },
  requester: { label: 'Pelapor', desc: 'Membuat tiket keluhan/masalah IT dan memantau tiketnya sendiri.' },
};
/** Peran yang bisa diberikan ke email Google. */
export const GOOGLE_ROLES: Role[] = ['agent', 'requester'];

export type Status3 = [label: string, cls: string];
/** Status tiket => [label, kelas badge]. */
export const TICKET_STATUS: Record<string, Status3> = {
  new: ['Baru', 'text-bg-primary'],
  in_progress: ['Diproses', 'text-bg-info'],
  waiting: ['Menunggu pelapor', 'text-bg-warning'],
  resolved: ['Selesai', 'text-bg-success'],
  closed: ['Ditutup', 'text-bg-secondary'],
};
/** Status yang masih perlu ditangani. */
export const OPEN_STATUS = ['new', 'in_progress', 'waiting'];

export interface MenuItem {
  label: string;
  url?: string;
  icon: string;
  children?: MenuItem[];
}

/**
 * Halaman yang isinya belum dibuat: tampil "Segera hadir" lewat src/app/(admin)/admin/[slug]/page.tsx.
 * Saat sebuah menu dikerjakan, buat halaman nyatanya (src/app/(admin)/admin/<slug>/page.tsx) lalu hapus dari sini.
 */
export const PLACEHOLDERS: Record<string, { title: string; icon: string; plan: string[] }> = {
  'my-tickets': { title: 'Tiket Saya', icon: 'ri-file-list-2-line', plan: ['Daftar tiket yang Anda buat beserta statusnya.', 'Balas pertanyaan Tim IT, konfirmasi selesai, dan beri penilaian layanan.'] },
  team: { title: 'Petugas & Penugasan', icon: 'ri-team-line', plan: ['Daftar petugas Tim IT dan beban tiket aktif masing-masing.', 'Aturan penugasan per kategori, dan status tersedia/cuti.'] },
  reports: { title: 'Laporan', icon: 'ri-bar-chart-box-line', plan: ['Jumlah tiket per periode, kategori, jenjang, dan petugas.', 'Rata-rata waktu respon dan penyelesaian, kepatuhan SLA, penilaian layanan.', 'Ekspor CSV.'] },
  kb: { title: 'Basis Pengetahuan', icon: 'ri-book-open-line', plan: ['Kelola artikel solusi dan FAQ (mis. cara sambung Wi-Fi, reset password, printer): tulis, ubah, terbitkan, sembunyikan.', 'Artikel yang terbit tampil di halaman publik /kb.'] },
};

/** Menu Tim IT dan superadmin. Pengaturan hanya tampil untuk superadmin (PIN_ONLY_PAGES). */
export const STAFF_MENU: MenuItem[] = [
  { label: 'Dashboard', url: '/admin', icon: 'ri-dashboard-line' },
  { label: 'Tiket', icon: 'ri-ticket-2-line', children: [
    { label: 'Semua Tiket', url: '/admin/tickets', icon: 'ri-list-check-2' },
    { label: 'Baru', url: '/admin/tickets-new', icon: 'ri-inbox-line' },
    { label: 'Diproses', url: '/admin/tickets-progress', icon: 'ri-loader-2-line' },
    { label: 'Menunggu Pelapor', url: '/admin/tickets-waiting', icon: 'ri-chat-history-line' },
    { label: 'Selesai', url: '/admin/tickets-done', icon: 'ri-checkbox-circle-line' },
    { label: 'Buat Tiket', url: '/admin/new-ticket', icon: 'ri-add-circle-line' },
  ] },
  { label: 'Tim IT', url: '/admin/team', icon: 'ri-team-line' },
  { label: 'Laporan', url: '/admin/reports', icon: 'ri-bar-chart-box-line' },
  { label: 'Basis Pengetahuan', url: '/admin/kb', icon: 'ri-book-open-line' },
  { label: 'Pengaturan', icon: 'ri-settings-3-line', children: [
    { label: 'Identitas & SSL', url: '/admin/identity', icon: 'ri-building-line' },
    { label: 'Pengguna & Peran', url: '/admin/users', icon: 'ri-shield-user-line' },
    { label: 'Kategori', url: '/admin/categories', icon: 'ri-price-tag-3-line' },
    { label: 'Jenjang', url: '/admin/levels', icon: 'ri-node-tree' },
    { label: 'Login Google', url: '/admin/google', icon: 'ri-google-line' },
    { label: 'Email', url: '/admin/email', icon: 'ri-mail-settings-line' },
    { label: 'Backup & Restore', url: '/admin/backup', icon: 'ri-database-2-line' },
    { label: 'Ganti PIN', url: '/admin/pin', icon: 'ri-lock-password-line' },
    { label: 'Log', url: '/admin/logs', icon: 'ri-file-list-3-line' },
  ] },
];

/** Menu Pelapor. */
export const REQUESTER_MENU: MenuItem[] = [
  { label: 'Beranda', url: '/admin', icon: 'ri-home-4-line' },
  { label: 'Buat Tiket', url: '/lapor', icon: 'ri-add-circle-line' }, // formulir publik
  { label: 'Tiket Saya', url: '/admin/my-tickets', icon: 'ri-file-list-2-line' },
  { label: 'Basis Pengetahuan', url: '/kb', icon: 'ri-book-open-line' }, // halaman publik
];

/** Halaman yang boleh dibuka pelapor. */
export const REQUESTER_PAGES = REQUESTER_MENU.map((m) => m.url!);
/** Halaman khusus pelapor (disembunyikan dari menu staff). */
export const REQUESTER_ONLY_PAGES = ['/admin/my-tickets'];

/** Halaman yang hanya bisa dibuka setelah masuk dengan PIN. */
export const PIN_ONLY_PAGES = ['/admin/identity', '/admin/users', '/admin/categories', '/admin/levels', '/admin/google', '/admin/email', '/admin/backup', '/admin/pin', '/admin/logs'];

/** Pilihan ikon kategori masalah (Pengaturan > Kategori). Hanya ikon dari daftar ini yang diterima server. */
export const CATEGORY_ICONS: [icon: string, label: string][] = [
  ['ri-computer-line', 'Komputer'], ['ri-macbook-line', 'Laptop'], ['ri-smartphone-line', 'Ponsel'], ['ri-tablet-line', 'Tablet'],
  ['ri-apps-line', 'Aplikasi'], ['ri-window-line', 'Sistem operasi'], ['ri-code-box-line', 'Program'], ['ri-shield-check-line', 'Keamanan'],
  ['ri-wifi-line', 'Wi-Fi'], ['ri-global-line', 'Internet'], ['ri-router-line', 'Jaringan'], ['ri-server-line', 'Server'],
  ['ri-account-circle-line', 'Akun'], ['ri-mail-line', 'Email'], ['ri-lock-password-line', 'Password'], ['ri-google-line', 'Google'],
  ['ri-printer-line', 'Printer'], ['ri-scan-line', 'Scanner'], ['ri-projector-line', 'Proyektor'], ['ri-tv-2-line', 'Layar / TV'],
  ['ri-mic-line', 'Audio'], ['ri-camera-line', 'Kamera / CCTV'], ['ri-phone-line', 'Telepon'], ['ri-keyboard-line', 'Periferal'],
  ['ri-database-2-line', 'Data'], ['ri-cloud-line', 'Cloud'], ['ri-plug-line', 'Listrik'], ['ri-tools-line', 'Perbaikan'],
  ['ri-shopping-cart-line', 'Pengadaan'], ['ri-graduation-cap-line', 'Pembelajaran'], ['ri-question-line', 'Lainnya'],
];


/** Saluran laporan untuk tiket yang dibuat Tim IT (Buat Tiket). Tiket dari formulir web: channel ''. */
export const TICKET_CHANNELS: Record<string, [label: string, icon: string, phrase: string]> = {
  phone: ['Telepon', 'ri-phone-line', 'lewat telepon'],
  whatsapp: ['WhatsApp', 'ri-whatsapp-line', 'lewat WhatsApp'],
  walkin: ['Datang langsung', 'ri-walk-line', 'datang langsung'],
  email: ['Email', 'ri-mail-line', 'lewat email'],
  other: ['Lainnya', 'ri-chat-3-line', 'lewat saluran lain'],
};
