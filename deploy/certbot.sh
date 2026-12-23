#!/bin/sh
# Get the certificate, then check twice a day whether it needs renewing.
# After a failure wait an hour: Let's Encrypt limits failed attempts.
trap 'exit 0' TERM INT
sleep 10 & wait $!
while :; do
  if certbot certonly --webroot -w /var/www/acme -d "$DOMAIN" --cert-name "$DOMAIN" \
      --non-interactive --agree-tos --register-unsafely-without-email --keep-until-expiring; then
    pause=43200
  else
    echo "No certificate yet. Check that ports 80 and 443 reach the Pi, then run: docker compose restart certbot"
    pause=3600
  fi
  sleep "$pause" & wait $!
done
