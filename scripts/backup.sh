#!/usr/bin/env bash
# Backup database kamus_jepang ke folder backups/ (jalankan dari folder kamus-jepang/)
set -euo pipefail

AKAR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$AKAR"

NAMA_BERKAS="kamus_jepang-$(date +%Y%m%d-%H%M%S).sql"
FOLDER="$AKAR/backups"
mkdir -p "$FOLDER"

echo "Membuat backup → $FOLDER/$NAMA_BERKAS"
docker compose exec -T db sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction "$MYSQL_DATABASE"' \
  > "$FOLDER/$NAMA_BERKAS"

echo "Selesai. Ukuran: $(du -h "$FOLDER/$NAMA_BERKAS" | cut -f1)"
echo "Kembalikan dengan: bash scripts/restore.sh $FOLDER/$NAMA_BERKAS"
