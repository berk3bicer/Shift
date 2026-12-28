#!/usr/bin/env bash
# Belge dosyalarının klasörünü, şifre anahtarını ve günlük kopyasını hazırlar. Root ile; tekrar çalıştırmak
# zararsızdır. node-kur.sh çağırır: eski yayinla.sh de o dosyayı çalıştırdığı için ilk yayında da anahtar üretilir.
set -euo pipefail

AYAR=/etc/shiftle/api.env
BURADA="$(cd "$(dirname "$0")" && pwd)"

install -d -o shiftle -g shiftle -m 700 /var/lib/shiftle/belgeler /var/backups/shiftle-belgeler

# Anahtar bir kez üretilir ve BİR DAHA DEĞİŞMEZ: değişirse yüklenmiş dosyalar açılamaz.
# Kopyalara girmez; /etc/shiftle/api.env'deki satırı sunucu dışında güvenli bir yerde de sakla.
# (api.env henüz yoksa kurulum.sh anahtarı dosyayı yazarken koyar.)
if [ -f "$AYAR" ] && ! grep -q '^Documents__Key=.' "$AYAR"; then
  key="$(openssl rand -base64 32)"
  printf '\nDocuments__BasePath=/var/lib/shiftle/belgeler\nDocuments__Key=%s\n' "$key" >> "$AYAR"
  echo "Belge şifre anahtarı üretildi ($AYAR). Bir kopyasını sunucu dışında sakla."
fi

install -m 644 "$BURADA"/shiftle-belge-yedek.service "$BURADA"/shiftle-belge-yedek.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --quiet --now shiftle-belge-yedek.timer
