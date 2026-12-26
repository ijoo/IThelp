#!/usr/bin/env bash
# Dijalankan ithelp-update (sebagai root) setelah rilis baru terpasang, dari folder rilis baru.
# Tempat perubahan di host yang perlu ikut versi baru (nginx, folder, dsb.). Harus aman dijalankan berulang.
set -euo pipefail
REL=$(cd "$(dirname "$0")/.." && pwd)
ENV_FILE=/etc/ithelp/env

# 2.1.0: unggah file backup untuk restore butuh batas lebih dari 5 MB.
SITE=/etc/nginx/sites-available/ithelp.conf
if [ -f "$SITE" ] && grep -q 'client_max_body_size 5m;' "$SITE"; then
  sed -i 's/client_max_body_size 5m;/client_max_body_size 64m;/' "$SITE"
  if nginx -t 2>/dev/null; then systemctl reload nginx; echo "    nginx: batas unggahan 64 MB"; fi
fi

# 2.2.0: timer backup harian berjalan 23.00 zona waktu sekolah (OnCalendar ... <TZ>), service memakai --scheduled
# (cek jadwal Google Drive). Dipasang dari sini juga, karena ithelp-update versi lama memasang timer apa adanya.
TZV=$(sed -n 's/^TZ=//p' "$ENV_FILE" 2>/dev/null | tail -1)
NEW_TIMER=$(sed -e "s#@TZ@#${TZV:-Asia/Jakarta}#g" "$REL/deploy/ithelp-backup.timer")
if [ "$NEW_TIMER" != "$(cat /etc/systemd/system/ithelp-backup.timer 2>/dev/null)" ] \
  || ! cmp -s "$REL/deploy/ithelp-backup.service" /etc/systemd/system/ithelp-backup.service; then
  printf '%s\n' "$NEW_TIMER" > /etc/systemd/system/ithelp-backup.timer
  install -m 0644 "$REL/deploy/ithelp-backup.service" /etc/systemd/system/ithelp-backup.service
  systemctl daemon-reload
  systemctl is-enabled --quiet ithelp-backup.timer 2>/dev/null && systemctl restart ithelp-backup.timer
  echo "    timer backup: 23.00 ${TZV:-Asia/Jakarta}"
fi

# 2.5.0: Certbot terbaru (pip, /opt/certbot; mendukung sertifikat untuk alamat IP) menggantikan certbot apt,
# perpanjangan lewat ithelp-certbot.timer (tiap 6 jam), folder webroot validasi Let's Encrypt.
install -d -m 0755 /var/www/ithelp-acme
bash "$REL/deploy/certbot-install.sh" --upgrade || echo "    PERINGATAN: certbot terbaru gagal dipasang (lanjut)"
if ! cmp -s "$REL/deploy/ithelp-certbot.timer" /etc/systemd/system/ithelp-certbot.timer \
  || ! cmp -s "$REL/deploy/ithelp-certbot.service" /etc/systemd/system/ithelp-certbot.service; then
  install -m 0644 "$REL/deploy/ithelp-certbot.service" /etc/systemd/system/ithelp-certbot.service
  install -m 0644 "$REL/deploy/ithelp-certbot.timer" /etc/systemd/system/ithelp-certbot.timer
  systemctl daemon-reload
  systemctl enable --now ithelp-certbot.timer >/dev/null 2>&1
  systemctl restart ithelp-certbot.timer
  echo "    timer perpanjangan SSL: tiap 6 jam"
fi

# 2.6.0: Pengaturan > Identitas & SSL: aplikasi menulis permintaan ke /var/lib/ithelp/ssl-request (milik ithelp),
# ithelp-ssl.path menjalankan ithelp-domain --apply-request sebagai root; status di /var/lib/ithelp/ssl-status.json.
install -d -m 0755 -o root -g root /var/lib/ithelp
install -d -m 0700 -o ithelp -g ithelp /var/lib/ithelp/ssl-request
if ! cmp -s "$REL/deploy/ithelp-ssl.path" /etc/systemd/system/ithelp-ssl.path \
  || ! cmp -s "$REL/deploy/ithelp-ssl.service" /etc/systemd/system/ithelp-ssl.service; then
  install -m 0644 "$REL/deploy/ithelp-ssl.path" /etc/systemd/system/ithelp-ssl.path
  install -m 0644 "$REL/deploy/ithelp-ssl.service" /etc/systemd/system/ithelp-ssl.service
  systemctl daemon-reload
  systemctl enable --now ithelp-ssl.path >/dev/null 2>&1
  echo "    pengaturan SSL dari web: aktif (ithelp-ssl.path)"
fi
