#!/bin/sh
# Point the DuckDNS name at this network's public IP every 5 minutes.
trap 'exit 0' TERM INT
if [ -z "$DUCKDNS_TOKEN" ]; then echo "No DUCKDNS_TOKEN set, nothing to update."; fi
last=
while :; do
  if [ -n "$DUCKDNS_TOKEN" ]; then
    answer=$(wget -qO- -T 20 "https://www.duckdns.org/update?domains=${DOMAIN%.duckdns.org}&token=$DUCKDNS_TOKEN&ip=" 2>/dev/null) || answer=unreachable
    [ "$answer" = "$last" ] || echo "DuckDNS: $answer"
    last=$answer
  fi
  sleep 300 & wait $!
done
