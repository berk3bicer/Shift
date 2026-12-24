#!/usr/bin/env bash
# GitHub'daki main'i derler ve yayına alır. Root ile, sunucuda. Yeni sürüm açılmazsa öncekine döner.
# Belirli bir sürüm için: yayinla.sh <commit>
set -euo pipefail

KOD=/opt/shiftle/kod
GUNCEL=/opt/shiftle/guncel
AYAR=/etc/shiftle/api.env

as_app() { runuser -u shiftle -- env HOME=/var/lib/shiftle NEXT_TELEMETRY_DISABLED=1 DOTNET_CLI_TELEMETRY_OPTOUT=1 "$@"; }

# Servis dosyaları sürümle birlikte gelir: geri dönüşte onlar da eskiye döner.
switch_to() {
  ln -sfn "$1" "$GUNCEL"
  install -m 644 "$1"/deploy/shiftle-*.service /etc/systemd/system/ &&
    systemctl daemon-reload &&
    systemctl enable --quiet shiftle-api shiftle-web shiftle-site &&
    systemctl restart shiftle-api shiftle-web shiftle-site
}

healthy() {
  local url ok
  for url in http://127.0.0.1:5203/health http://127.0.0.1:3000/login http://127.0.0.1:3001/; do
    ok=
    for _ in {1..30}; do
      if curl -fsS -o /dev/null --max-time 5 "$url" 2>/dev/null; then ok=1; break; fi
      sleep 2
    done
    [ -n "$ok" ] || { echo "Cevap yok: $url"; return 1; }
  done
}

# Tek işlevde: git aşağıda bu dosyanın kendisini de değiştirebilir, bash önce hepsini okumuş olur.
main() {
  [ "$(id -u)" = 0 ] || { echo "Root ile çalıştır."; exit 1; }
  [ -f "$AYAR" ] || { echo "Önce deploy/kurulum.sh çalışmalı."; exit 1; }
  exec 9>/run/shiftle-yayinla.lock
  flock -n 9 || { echo "Başka bir yayın sürüyor."; exit 1; }
  cd /

  echo "→ Kod alınıyor"
  as_app git -C "$KOD" fetch --prune origin
  local sha previous release
  sha="$(as_app git -C "$KOD" rev-parse --verify "${1:-origin/main}^{commit}")"
  as_app git -C "$KOD" checkout --quiet --force --detach "$sha"
  previous="$(readlink -f "$GUNCEL" || true)"
  release="/opt/shiftle/surumler/$(date +%Y%m%d-%H%M%S)-${sha:0:7}"
  as_app mkdir "$release"
  as_app git -C "$KOD" archive "$sha" | as_app tar -x -C "$release"

  echo "→ Derleniyor (birkaç dakika sürebilir, eski sürüm bu sırada çalışır)"
  as_app dotnet publish "$release/src/Shift.API" -c Release -o "$release/api"
  as_app env NEXT_PUBLIC_MARKETING_URL=https://shiftle.com.tr \
    sh -c 'cd "$1" && npm ci --no-audit --no-fund && npm run build && npm prune --omit=dev --no-audit --no-fund' _ "$release/web"
  as_app env NEXT_PUBLIC_APP_URL=https://app.shiftle.com.tr NEXT_PUBLIC_SITE_URL=https://shiftle.com.tr \
    sh -c 'cd "$1" && npm ci --no-audit --no-fund && npm run build && npm prune --omit=dev --no-audit --no-fund' _ "$release/marketing"

  # İlk yayında bir kez: bildirim anahtarları ve yönetim ekranının girişi.
  local api=(as_app dotnet "$release/api/Shift.API.dll") keys email hash
  if ! grep -q '^Push__PrivateKey=.' "$AYAR"; then
    keys="$("${api[@]}" bildirim-anahtari)"
    echo "$keys" >> "$AYAR"
  fi
  if ! grep -q '^Admin__PasswordHash=.' "$AYAR" && [ -t 0 ]; then
    echo "Yönetim ekranı (app.shiftle.com.tr/yonetim) için giriş belirle."
    read -rp "E-posta: " email
    until hash="$("${api[@]}" yonetim-sifresi)"; do :; done
    printf "Admin__Email=%s\nAdmin__PasswordHash='%s'\n" "$email" "$hash" >> "$AYAR"
  fi

  echo "→ Veritabanının kopyası alınıyor"
  runuser -u postgres -- pg_dump -Fc -f "/var/backups/shiftle/$(basename "$release").dump" shiftle

  echo "→ Yeni sürüme geçiliyor"
  if ! switch_to "$release" || ! healthy; then
    journalctl -u shiftle-api -u shiftle-web -u shiftle-site -n 40 --no-pager
    if [ -d "$previous/api" ]; then
      echo "Yeni sürüm açılmadı, öncekine dönülüyor."
      if switch_to "$previous" && healthy; then echo "Önceki sürüm çalışıyor."; else echo "Önceki sürüm de açılmadı."; fi
    else
      echo "Yeni sürüm açılmadı. Yukarıdaki satırlar nedenini söyler."
    fi
    exit 1
  fi

  caddy validate --adapter caddyfile --config "$release/deploy/Caddyfile"
  install -m 644 "$release/deploy/Caddyfile" /etc/caddy/Caddyfile
  systemctl reload-or-restart caddy

  # Yalnız çalışan ve bir önceki sürüm kalır.
  find /opt/shiftle/surumler -mindepth 1 -maxdepth 1 ! -path "$release" ! -path "${previous:-$release}" -exec rm -rf {} +

  grep -q '^Email__Host=.' "$AYAR" || echo "UYARI: Email__Host boş, e-posta gitmiyor ($AYAR)."
  echo "Yayında: ${sha:0:7}"
}

main "$@"
exit
