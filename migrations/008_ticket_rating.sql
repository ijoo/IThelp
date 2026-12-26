-- Menu Tiket Saya: pelapor mengonfirmasi tiket selesai dan memberi penilaian layanan (tickets.rating 1-5 sudah ada).
ALTER TABLE tickets ADD COLUMN rating_note text NOT NULL DEFAULT '';
ALTER TABLE tickets ADD COLUMN rated_at timestamp(0);
