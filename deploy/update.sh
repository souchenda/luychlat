#!/usr/bin/env bash
# Pull the latest code, apply new database migrations and deploy with zero
# downtime. Run from the repository folder on the Droplet:
#   ./deploy/update.sh
#
# Blue / green: the new version starts in the idle slot next to the running
# one, and Nginx is switched to it (nginx -s reload, no dropped requests) only
# once it is healthy; then the old slot stops. A failed build or health check
# leaves the running version untouched.
#   blue   project luysmart        container luysmart        port 3000
#   green  project luysmart-green  container luysmart-green  port 3001
# deploy/run/active-slot says which one Nginx points at (the app reads it too:
# only the active slot runs the bot's reminders and posts).
set -euo pipefail

cd "$(dirname "$0")/.."

if [ "${1:-}" != "--pulled" ]; then
  echo "→ Pulling latest code"
  git pull --ff-only
  # Run the version of this script that was just pulled.
  exec ./deploy/update.sh --pulled
fi

# The founder hears of every release (deploy/deploy-notify.sh — his private chat only): a failed step sends one
# «Deploy Failed» card per commit; a live version, the «Production (Live)» card at the end.
prev_deployed=$(cat deploy/.deployed 2>/dev/null || echo "")
step="database migration"
notify_failure() {
  local code=$?
  rm -f deploy/run/building-deploy
  [ "$code" = "0" ] || bash ./deploy/deploy-notify.sh fail "$step" "$code" || true
}
trap notify_failure EXIT

echo "→ Updating the database"
./deploy/migrate.sh

echo "→ Nginx: upstream switch and maintenance page"
zero_downtime=1
sudo_cmd=""
[ "$(id -u)" -eq 0 ] || sudo_cmd="sudo"
$sudo_cmd bash ./deploy/nginx-setup.sh || zero_downtime=0

slot_project() { [ "$1" = "green" ] && echo "luysmart-green" || echo "luysmart"; }
slot_port() { [ "$1" = "green" ] && echo 3001 || echo 3000; }

active=$(cat deploy/run/active-slot 2>/dev/null || echo blue)
[ "$active" = "green" ] || active=blue
if [ "$zero_downtime" = "1" ]; then
  [ "$active" = "blue" ] && next=green || next=blue
else
  # Nginx couldn't be prepared: restart in place (a short gap) as before.
  echo "! Nginx is not set up for switching: restarting in place"
  next=$active
fi

compose() {
  local slot=$1
  shift
  COMPOSE_PROJECT_NAME=$(slot_project "$slot") CONTAINER_NAME=$(slot_project "$slot") APP_PORT=$(slot_port "$slot") APP_SLOT=$slot \
    docker compose "$@"
}

# What this release changed, for the build's tests (scripts/affected-tests.mjs — only those that cover it; founder,
# 5/11/2026). Unknown history → «ALL», the whole suite.
if [ -n "$prev_deployed" ] && git diff --name-only "$prev_deployed" HEAD > changed-files.txt 2>/dev/null; then :; else echo ALL > changed-files.txt; fi
mkdir -p deploy/run
# The build's CPU is not an incident: the watchdog leaves CPU and RAM out while this marker exists (founder, 21/10/2026 —
# lib/server/health-watchdog › BUILD_MARKERS). Removed when the script ends, whatever happens.
date +%s > deploy/run/building-deploy
echo "→ Building $next (port $(slot_port "$next")) while $active keeps serving"
step="build (golden paths, tests, Next.js)"
compose "$next" build
step="container start"
if [ "$next" != "$active" ]; then
  compose "$next" down --remove-orphans >/dev/null 2>&1 || true
fi
compose "$next" up -d

echo "→ Waiting for the health check"
step="health check"
container=$(slot_project "$next")
healthy=0
for i in $(seq 1 40); do
  status=$(docker inspect --format '{{.State.Health.Status}}' "$container" 2>/dev/null || echo "starting")
  if [ "$status" = "healthy" ] && wget -qO- "http://127.0.0.1:$(slot_port "$next")/api/health" >/dev/null 2>&1; then
    healthy=1
    break
  fi
  sleep 3
done
if [ "$healthy" != "1" ]; then
  echo "✗ $container did not become healthy. Recent logs:"
  compose "$next" logs --tail=50 app || true
  if [ "$next" != "$active" ]; then
    compose "$next" down >/dev/null 2>&1 || true
    echo "  $active is still serving."
  fi
  exit 1
fi
echo "✓ $container is healthy"

step="Nginx switch"
if [ "$next" != "$active" ]; then
  echo "→ Switching Nginx to $next"
  $sudo_cmd bash ./deploy/nginx-setup.sh --switch "$(slot_port "$next")"
  echo "$next" > deploy/run/active-slot
  # Requests already sent to the old slot get time to finish (stop_grace_period).
  sleep 5
  echo "→ Stopping $active"
  compose "$active" down --timeout 30 >/dev/null 2>&1 || true
else
  echo "$next" > deploy/run/active-slot
fi

# Official Telegram bot: activate with the token from .env (skipped without it).
COMPOSE_PROJECT_NAME=$(slot_project "$next") CONTAINER_NAME=$(slot_project "$next") APP_PORT=$(slot_port "$next") APP_SLOT=$next \
  bash ./deploy/bot-activate.sh || echo "! Bot activation failed (the app is deployed; activate it in /admin)"
git rev-parse HEAD > deploy/.deployed
# Live and healthy: what follows is bookkeeping and never counts as a failed deploy.
trap - EXIT
# The image prunes below are still build work: the build marker goes when the script ends.
trap 'rm -f deploy/run/building-deploy' EXIT
# Super Admin › Development: record the commits this deploy shipped (never fails the deploy).
bash ./deploy/changelog-sync.sh || echo "! Changelog not recorded (the app is deployed)"
# Security stats (blocked / rate-limited requests per minute) every 5 minutes, plus a backfill of the last day now.
if [ -d /etc/cron.d ] && [ ! -f /etc/cron.d/luychlat-security ]; then
  echo "*/5 * * * * root cd $(pwd) && bash deploy/security-stats.sh >/dev/null 2>&1" > /etc/cron.d/luychlat-security
fi
bash ./deploy/security-stats.sh 1440 || echo "! Security stats not recorded"
# Weekly clean-up, Sundays 03:00 (the host runs on Cambodia time) — deploy/weekly-prune.sh, logged. Rewritten when the
# schedule changes (founder, 20/10/2026: 02:00 → 03:00).
prune_cron="0 3 * * 0 root cd $(pwd) && bash deploy/weekly-prune.sh >/dev/null 2>&1"
if [ -d /etc/cron.d ] && [ "$(cat /etc/cron.d/luychlat-weekly-prune 2>/dev/null)" != "$prune_cron" ]; then
  echo "$prune_cron" > /etc/cron.d/luychlat-weekly-prune
fi
# The deploy and APK build logs, rotated weekly, 4 kept (founder, 30/12/2026 — the deploy log had reached 212 MB):
# deploy/logrotate-luysmart, (re)installed only when missing or different. Never fails a live release.
if [ -d /etc/logrotate.d ] && ! cmp -s deploy/logrotate-luysmart /etc/logrotate.d/luysmart-deploy; then
  install -m 0644 deploy/logrotate-luysmart /etc/logrotate.d/luysmart-deploy || echo "! Log rotation not installed (the app is deployed)"
fi
# Lets auto-update.sh redeploy when .env changes (e.g. a new token).
sha256sum .env 2>/dev/null | cut -d' ' -f1 > deploy/.deployed-env || true
# Every image no container runs (founder, 21/10/2026): with Docker's containerd store the old build layers stay «shared»
# with unused images (the JDK, Node, Postgres) and no cache trim frees them — 35 GB came back only once these went. They
# are pulled again by the migration or APK step that needs them; the running app's image always stays.
docker image prune -af >/dev/null 2>&1 || echo "! Unused images not removed (the app is deployed)"
# The build cache, trimmed to its newest 2 GB after every release (founder, 20/10/2026 — fifteen releases in a day left
# 32 GB of cache; the weekly clean-up alone let it pile up). The newest layers stay. Never fails a live release.
docker builder prune -f --keep-storage 2GB >/dev/null 2>&1 || echo "! Build cache not trimmed (the app is deployed)"
# Docker's build history older than a day (founder, 21/10/2026 — it pinned ~30 GB of old layers the cache trim never
# reached): deploy/prune-build-history.sh, zero downtime. Never fails a live release.
bash ./deploy/prune-build-history.sh 24 || echo "! Build history not pruned (the app is deployed)"
echo "✓ Deployed $(git rev-parse --short HEAD) on $next"
bash ./deploy/deploy-notify.sh ok "$prev_deployed" || echo "! Deploy notice not sent (the app is deployed)"
# The website, if this release changed it and deploy/website-sync.sh has not published it yet (the safety net: it
# normally went out minutes after the push, before this build). Never fails a live release.
bash ./deploy/website-sync.sh HEAD || echo "! Website not synced (the app is deployed)"
