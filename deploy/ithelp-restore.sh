#!/usr/bin/env bash
# ithelp-restore FILE.dump [-y] — kembalikan database IThelp dari backup (mengganti semua data sekarang).
# FILE = .dump dari ithelp-backup, backup harian, atau Pengaturan > Backup & Restore (juga dari VPS lain / versi lama).
# Aman: backup dipulihkan dulu ke database sementara; database lama baru diganti bila pemulihan berhasil.
# Kondisi sekarang juga dibackup dulu (ithelp-backup).
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "jalankan sebagai root: sudo ithelp-restore FILE" >&2; exit 1; }
FILE=${1:-}
if [ -z "$FILE" ]; then
  echo "Pakai: sudo ithelp-restore FILE.dump"; echo "Backup tersedia (terbaru dulu):"
  ls -1t /var/backups/ithelp/*.dump /var/backups/ithelp/sebelum-hapus/*.dump 2>/dev/null | head -20
  exit 1
fi
[ -f "$FILE" ] || { echo "file tidak ada: $FILE" >&2; exit 1; }
pgq() { runuser -u postgres -- psql -v ON_ERROR_STOP=1 -qtAX "$@"; }
LIST=$(mktemp); chmod 0644 "$LIST"
trap 'rm -f "$LIST"' EXIT
# File dibaca root lalu dikirim lewat stdin (postgres tidak perlu hak baca). Ekstensi dibuat sendiri, jadi dilewati.
runuser -u postgres -- pg_restore --list < "$FILE" > "$LIST.all" 2>/dev/null \
  || { rm -f "$LIST.all"; echo "bukan file backup IThelp yang valid: $FILE" >&2; exit 1; }
grep -v -E ' EXTENSION | COMMENT - EXTENSION ' "$LIST.all" > "$LIST"; rm -f "$LIST.all"

if [ "${2:-}" != "-y" ]; then
  read -r -p "Semua data IThelp sekarang akan diganti isi $FILE. Lanjut? [ketik YA] " ans </dev/tty
  [ "$ans" = "YA" ] || { echo "Dibatalkan."; exit 1; }
fi

echo "1/3 Memulihkan ke database sementara..."
pgq -d postgres -c "DROP DATABASE IF EXISTS ithelp_restore" -c "CREATE DATABASE ithelp_restore OWNER ithelp ENCODING 'UTF8' TEMPLATE template0"
pgq -d ithelp_restore -c "CREATE EXTENSION IF NOT EXISTS citext"
if ! runuser -u postgres -- pg_restore --no-owner --role=ithelp --exit-on-error --use-list="$LIST" --dbname=ithelp_restore < "$FILE"; then
  pgq -d postgres -c "DROP DATABASE IF EXISTS ithelp_restore"
  echo "Pemulihan gagal; database sekarang tidak diubah." >&2; exit 1
fi

echo "2/3 Backup kondisi sekarang:"
/usr/local/sbin/ithelp-backup || echo "(backup gagal / database kosong, dilanjutkan)"

echo "3/3 Mengganti database..."
systemctl stop ithelp
trap 'rm -f "$LIST"; systemctl start ithelp' EXIT
pgq -d postgres <<'SQL'
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('ithelp', 'ithelp_restore') AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS ithelp_old;
ALTER DATABASE ithelp RENAME TO ithelp_old;
ALTER DATABASE ithelp_restore RENAME TO ithelp;
DROP DATABASE ithelp_old;
SQL
# Backup dari versi lama: jalankan migrasi supaya skemanya sesuai versi aplikasi yang terpasang.
if [ -f /opt/ithelp/app/scripts/migrate.mjs ]; then
  ( cd /opt/ithelp/app && runuser -u ithelp -- env HOME=/opt/ithelp bash -c 'set -a; . /etc/ithelp/env; set +a; node scripts/migrate.mjs' )
fi
echo "Database dipulihkan dari $FILE."
