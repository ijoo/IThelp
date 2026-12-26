-- Email nomor tiket ke pelapor (Pengaturan > Email).
ALTER TABLE tickets
  ADD COLUMN requester_email text NOT NULL DEFAULT '',   -- tujuan email nomor tiket (akun Google, atau diisi di formulir)
  ADD COLUMN mail_sent_at timestamp(0);                   -- kapan email nomor tiket berhasil dikirim (NULL = belum/gagal)
