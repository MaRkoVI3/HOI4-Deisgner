#!/bin/sh
# Run once on the Pi: sh deploy/setup-public.sh
# Asks for the DuckDNS name and token, fills in .env, starts nginx with HTTPS
# and schedules automatic updates and nightly backups. Safe to run again.
set -eu
cd "$(dirname "$0")/.."
dir=$(pwd)
[ -f .env ] || cp .env.example .env
mkdir -p data

printf 'DuckDNS name (for example my-hoi4): '
read -r name
name=${name#https://}; name=${name%/}; name=${name%.duckdns.org}
case $name in ''|*[!a-z0-9-]*) echo 'Use only small letters, numbers and dashes.'; exit 1;; esac

printf 'DuckDNS token (hidden while you paste): '
stty -echo 2>/dev/null || true
read -r token
stty echo 2>/dev/null || true
echo
case $token in ''|*[!a-zA-Z0-9-]*) echo 'That does not look like a DuckDNS token.'; exit 1;; esac

echo "The HTTPS certificate comes from Let's Encrypt. Their terms: https://letsencrypt.org/repository/"
printf 'Do you agree to them? [y/N] '
read -r agree
case $agree in y|Y|yes) ;; *) echo 'Stopped. Nothing was changed.'; exit 1;; esac

answer=$(curl -s -m 20 "https://www.duckdns.org/update?domains=$name&token=$token&ip=" || true)
[ "$answer" = OK ] || { echo "DuckDNS did not accept that name and token (answer: ${answer:-none})."; exit 1; }

set_env() {
  grep -v "^$1=" .env > .env.tmp || true
  echo "$1=$2" >> .env.tmp
  cat .env.tmp > .env
  rm .env.tmp
}
set_env DOMAIN "$name.duckdns.org"
set_env DUCKDNS_TOKEN "$token"
set_env PULL_POLICY always
set_env COMPOSE_FILE docker-compose.yml:docker-compose.public.yml
chmod 600 .env

docker compose up -d

{
  crontab -l 2>/dev/null | grep -v '# general-staff$' || true
  echo "*/5 * * * * sh '$dir/deploy/update.sh' 2>&1 | logger -t general-staff # general-staff"
  echo "0 3 * * * cd '$dir' && docker compose exec -T general-staff node scripts/backup.mjs 2>&1 | logger -t general-staff # general-staff"
} | crontab -

echo
echo "Started. When ports 80 and 443 reach this Pi, the site opens at https://$name.duckdns.org"
echo 'Watch the certificate: docker compose logs -f certbot'
