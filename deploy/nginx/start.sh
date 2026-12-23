#!/bin/sh
# Serve http.conf until there is a certificate, then https.conf. Checks every
# 30 seconds so new and renewed certificates load without a restart.
set -eu
live="/etc/letsencrypt/live/$DOMAIN"

state() {
  if [ -s "$live/fullchain.pem" ] && [ -s "$live/privkey.pem" ]; then
    cksum < "$live/fullchain.pem"
  else
    echo none
  fi
}
render() {
  if [ "$1" = none ]; then src=http; else src=https; fi
  sed "s/__DOMAIN__/$DOMAIN/g" "/deploy/$src.conf" > /etc/nginx/conf.d/default.conf
  echo "nginx: using $src.conf for $DOMAIN"
}

current=$(state)
render "$current"
(
  while sleep 30; do
    next=$(state)
    [ "$next" = "$current" ] && continue
    render "$next"
    if nginx -t && nginx -s reload; then current=$next; fi
  done
) &
exec nginx -g 'daemon off;'
