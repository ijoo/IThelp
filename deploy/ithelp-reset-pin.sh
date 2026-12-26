#!/usr/bin/env bash
# ithelp-reset-pin — atur ulang PIN admin (bila lupa). PIN ditanyakan di terminal.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "jalankan sebagai root: sudo ithelp-reset-pin" >&2; exit 1; }
cd /opt/ithelp/app
exec runuser -u ithelp -- env HOME=/opt/ithelp bash -c 'set -a; . /etc/ithelp/env; set +a; exec node scripts/reset-pin.mjs "$@"' _ "$@"
