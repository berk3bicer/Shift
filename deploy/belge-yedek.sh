#!/bin/sh
# Şifreli belge dosyalarını günde bir kopyalar. Silinen dosya kopyadan 14 gün sonra düşer.
# Anahtar kopyada yoktur (/etc/shiftle/api.env).
set -eu
s="${1:-/var/lib/shiftle/belgeler}"
y="${2:-/var/backups/shiftle-belgeler}"
cd "$s"
# Kopyalama hata verirse eskiler silinmez.
find . -type f ! -name '*.tmp' | {
  bad=0
  while IFS= read -r f; do
    if [ -e "$y/$f" ]; then
      touch "$y/$f"   # hâlâ duran dosyanın süresi yenilenir
    elif ! { mkdir -p "$y/${f%/*}" && cp "$f" "$y/$f.yarim" && mv "$y/$f.yarim" "$y/$f"; }; then
      rm -f "$y/$f.yarim"
      [ ! -e "$f" ] || bad=1   # bu arada silinmiş olması hata değil
    fi
  done
  exit "$bad"
}
find "$y" -type f -mtime +14 -delete
find "$y" -mindepth 1 -type d -empty -delete
