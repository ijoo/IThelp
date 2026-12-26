-- Menu Tim IT: status ketersediaan petugas. Petugas yang cuti dilewati penugasan otomatis per kategori
-- (categories.default_assignee_id).
ALTER TABLE users ADD COLUMN available boolean NOT NULL DEFAULT true;
