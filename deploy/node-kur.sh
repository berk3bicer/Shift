#!/usr/bin/env bash
# Node.js 24'ün son sürümünü kurar ya da günceller. kurulum.sh ve her yayında yayinla.sh çağırır:
# Node paket yöneticisinden gelmediği için güvenlik güncellemesini kendiliğinden almaz.
set -euo pipefail

case "$(dpkg --print-architecture)" in amd64) arch=x64 ;; arm64) arch=arm64 ;; *) echo "Desteklenmeyen işlemci."; exit 1 ;; esac
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt | grep "linux-$arch.tar.xz\$" > "$tmp/sums"
file="$(awk '{print $2}' "$tmp/sums")"
if [ "$(node -v 2>/dev/null || true)" != "$(cut -d- -f2 <<<"$file")" ]; then
  curl -fsSL "https://nodejs.org/dist/latest-v24.x/$file" -o "$tmp/$file"
  (cd "$tmp" && sha256sum -c sums)
  tar -xJf "$tmp/$file" -C /usr/local --strip-components=1 --no-same-owner
fi

# Belge klasörü, şifre anahtarı ve kopyası (her yayında denetlenir; var olana dokunmaz).
bash "$(dirname "$0")/belge-hazirla.sh"
