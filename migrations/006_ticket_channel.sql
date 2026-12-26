-- Buat Tiket oleh Tim IT: dari mana laporan diterima (phone, whatsapp, walkin, email, other; '' = formulir web).
ALTER TABLE tickets ADD COLUMN channel text NOT NULL DEFAULT '';
