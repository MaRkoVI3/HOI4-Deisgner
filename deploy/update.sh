#!/bin/sh
# Install the newest version. Cron runs this every 5 minutes on the Pi.
# See what it did with: journalctl -t general-staff
main() {
  cd "$(dirname "$0")/.." || exit 1
  exec 9>.update.lock
  flock -n 9 || exit 0

  before=$(git rev-parse HEAD)
  image_before=$(docker inspect -f '{{.Image}}' general-staff 2>/dev/null)
  git pull -q --ff-only || echo "git pull failed, keeping the current files"
  after=$(git rev-parse HEAD)

  if ! out=$(docker compose pull -q 2>&1 && docker compose up -d 2>&1); then
    echo "update failed: $out"
    exit 1
  fi
  if ! git diff --quiet "$before" "$after" -- deploy && [ -n "$(docker compose ps -q nginx 2>/dev/null)" ]; then
    docker compose restart nginx certbot duckdns >/dev/null 2>&1
  fi
  image_after=$(docker inspect -f '{{.Image}}' general-staff 2>/dev/null)
  if [ "$image_before" != "$image_after" ]; then
    echo "installed a new version ($after)"
    docker image prune -f >/dev/null
  fi
}
main
exit
