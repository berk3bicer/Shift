#!/usr/bin/env bash
# Boş Ubuntu 24.04 (ya da 26.04) sunucuyu hazırlar. Root ile çalışır, tekrar çalıştırmak zararsızdır:
# var olan sırlara ve veritabanına dokunmaz, programları günceller. Sonra yayinla.sh çalışır.
set -euo pipefail

REPO="${REPO:-https://github.com/berk3bicer/Shift.git}"
[ "$(id -u)" = 0 ] || { echo "Root ile çalıştır."; exit 1; }
export DEBIAN_FRONTEND=noninteractive

echo "→ Temel paketler"
apt-get update
apt-get upgrade -y
apt-get install -y ca-certificates curl gpg git openssl xz-utils ufw tzdata unattended-upgrades \
  debian-keyring debian-archive-keyring apt-transport-https postgresql-common dotnet-sdk-10.0
timedatectl set-timezone Europe/Istanbul

echo "→ PostgreSQL 17 (geliştirme ve testlerle aynı sürüm)"
/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
apt-get install -y postgresql-17

echo "→ Caddy (HTTPS)"
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key \
  | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
apt-get update
apt-get install -y caddy

echo "→ Node.js 24"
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

echo "→ Takas alanı (derleme sırasında bellek yetsin)"
if [ -z "$(swapon --show)" ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "→ Kullanıcı, klasörler, kod"
id shiftle >/dev/null 2>&1 || useradd --system --create-home --home-dir /var/lib/shiftle --shell /usr/sbin/nologin shiftle
install -d -o shiftle -g shiftle /opt/shiftle /opt/shiftle/surumler
install -d -o shiftle -g shiftle -m 700 /var/lib/shiftle/fotograflar
install -d -m 700 /etc/shiftle
# Yayın öncesi alınan veritabanı kopyaları 14 gün sonra kendiliğinden silinir.
echo 'd /var/backups/shiftle 0700 postgres postgres 14d' > /etc/tmpfiles.d/shiftle.conf
systemd-tmpfiles --create /etc/tmpfiles.d/shiftle.conf
[ -d /opt/shiftle/kod/.git ] || runuser -u shiftle -- git clone "$REPO" /opt/shiftle/kod

echo "→ Veritabanı"
# Parola yok: API aynı makineden, aynı adlı kullanıcıyla bağlanır.
pg() { runuser -u postgres -- psql -v ON_ERROR_STOP=1 -tAc "$1"; }
[ "$(pg "select 1 from pg_roles where rolname = 'shiftle'")" = 1 ] || pg "create role shiftle login"
[ "$(pg "select 1 from pg_database where datname = 'shiftle'")" = 1 ] || pg "create database shiftle owner shiftle"

echo "→ Ayar dosyaları"
umask 077
if [ ! -f /etc/shiftle/api.env ]; then
  secret() { openssl rand -base64 48; }
  bff="$(secret)"
  cat > /etc/shiftle/api.env <<EOF
# Bu dosya gizlidir. İçinde \$, boşluk ya da # geçen değeri 'tek tırnak' içine yaz.
# Değiştirince: systemctl restart shiftle-api

# E-POSTA: SenderTR bilgilerini doldur. Boş kalırsa davet ve doğrulama e-postası GİTMEZ.
# Email__Host: smtp.sendertr.com
Email__Host=
Email__User=
Email__Pass=
Email__Port=587
Email__FromAddress=merhaba@shiftle.com.tr
Email__FromName=Shiftle

# ABONELİK SAYFASI: sahibin göreceği iletişim ve havale bilgisi.
Billing__ContactEmail=merhaba@shiftle.com.tr
Billing__ContactPhone=
Billing__AccountName=
Billing__Iban=

# Buradan aşağısına dokunma.
ASPNETCORE_ENVIRONMENT=Production
ASPNETCORE_URLS=http://127.0.0.1:5203
ConnectionStrings__DefaultConnection='Host=/var/run/postgresql;Database=shiftle;Username=shiftle'
App__BaseUrl=https://app.shiftle.com.tr
FileStorage__PublicBaseUrl=https://app.shiftle.com.tr
FileStorage__LocalBasePath=/var/lib/shiftle/fotograflar
Push__Subject=mailto:merhaba@shiftle.com.tr
Jwt__Key=$(secret)
FileStorage__SigningSecret=$(secret)
Bff__SharedSecret=$bff
EOF
  cat > /etc/shiftle/web.env <<EOF
API_BASE_URL=http://127.0.0.1:5203
BFF_SHARED_SECRET=$bff
EOF
fi

echo "→ Güvenlik duvarı"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443
ufw --force enable
# Anahtarla giriş kurulmuşsa şifreyle giriş kapanır; kurulmamışsa dokunulmaz, dışarıda kalmayasın.
if [ -s /root/.ssh/authorized_keys ]; then
  echo 'PasswordAuthentication no' > /etc/ssh/sshd_config.d/00-shiftle.conf
  chmod 644 /etc/ssh/sshd_config.d/00-shiftle.conf
  sshd -t && systemctl reload ssh
else
  echo "UYARI: SSH anahtarı yok, sunucuya şifreyle girilebiliyor. Anahtarı ekleyip bu dosyayı yeniden çalıştır."
fi

echo
echo "Sunucu hazır. Sıra: nano /etc/shiftle/api.env, sonra bash /opt/shiftle/kod/deploy/yayinla.sh"
