#!/usr/bin/env bash
# Kembalikan database kamus_jepang dari berkas backup hasil scripts/backup.sh
set -euo pipefail

AKAR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$AKAR"

BERKAS="${1:-}"
if [ -z "$BERKAS" ] || [ ! -f "$BERKAS" ]; then
  echo "Pemakaian: bash scripts/restore.sh backups/kamus_jepang-YYYYMMDD-HHMMSS.sql"
  exit 1
fi

echo "Mengembalikan $BERKAS ke database..."
docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' < "$BERKAS"
echo "Selesai."
