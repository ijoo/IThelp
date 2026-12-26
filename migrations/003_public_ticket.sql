-- Halaman publik: tiket dari formulir /lapor (dengan login Google, atau nama pelapor bila Login Google belum diatur).
ALTER TABLE tickets
  ADD COLUMN requester_contact text NOT NULL DEFAULT '',            -- email / no. HP pelapor tanpa akun
  ADD COLUMN location_text text NOT NULL DEFAULT '',                -- lokasi / ruangan yang diketik pelapor
  ADD COLUMN source text NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'google', 'staff')),
  ADD COLUMN public_token text UNIQUE;                              -- tautan rahasia /tiket/<token> untuk cek status

-- Pembatas kiriman per IP (mis. key 'lapor:203.0.113.5'): hits dalam jendela waktu window_start (detik epoch).
CREATE TABLE rate_limits (
    key text PRIMARY KEY,
    hits integer NOT NULL,
    window_start bigint NOT NULL
);

CREATE INDEX kb_articles_published ON kb_articles (published, updated_at DESC);
