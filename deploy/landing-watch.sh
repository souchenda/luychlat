#!/bin/sh
# luychlat.com watched from outside, every 5 minutes (founder, 27/10/2026 — «how do I know if something goes wrong?»):
#   1. the site answers — https://luychlat.com/ with HTTP 200 and the brand on the page; 3 misses in a row (15 min) →
#      ONE Telegram message, one more when it is back;
#   2. the files are the ones published — /var/www/luychlat-landing must match the manifest deploy/landing-publish.sh
#      wrote; any change, added or removed file (a break-in, a hand edit) → ONE message at once, until it matches again.
# Where: DEVOPS_CHAT_ID («chat» or «chat:topic») from /opt/luysmart/.env, else the super admins' linked chats (as
# deploy/uptime-watch.sh). The bot token and the database URL are read from .env and never printed.
set -u
APP_DIR=${APP_DIR:-/opt/luysmart}
SITE=${SITE:-/var/www/luychlat-landing}
MANIFEST=${MANIFEST:-/var/lib/luychlat-landing/manifest.sha256}
STATE=${STATE:-/tmp/luychlat-landing-watch}
URL=${URL:-https://luychlat.com/}
FAILS_TO_PAGE=3

env_value() { grep -E "^$1=" "$APP_DIR/.env" 2>/dev/null | head -1 | cut -d= -f2- | sed 's/^"//; s/"$//'; }

send() {
  token=$(env_value TELEGRAM_BOT_TOKEN)
  [ -n "$token" ] || return 0
  route=$(env_value DEVOPS_CHAT_ID)
  # «LCA Ops» first (founder, 30/11/2026 — deploy/ops-chat.sh): the website card in 🚀, the site watch in 🩺.
  OPS_CHAT=""
  . "$APP_DIR/deploy/ops-chat.sh" 2>/dev/null && ops_split "$(ops_dest "${2:-alerts}" "$(env_value DATABASE_URL)")"
  if [ -n "$OPS_CHAT" ]; then
    chats=$OPS_CHAT
    thread=$OPS_THREAD
  elif [ -n "$route" ]; then
    chats=${route%%:*}
    thread=""
    case "$route" in *:*) thread=${route#*:} ;; esac
  else
    db=$(env_value DATABASE_URL)
    chats=$(docker run --rm -e DATABASE_URL="$db" postgres:17-alpine sh -c 'psql "$DATABASE_URL" -At -c "select l.chat_id from public.telegram_links l join public.app_admins a on a.user_id = l.user_id and a.role = '"'"'super_admin'"'"' where l.chat_id is not null"' 2>/dev/null)
    thread=""
  fi
  for chat in $chats; do
    if [ -n "$thread" ]; then
      curl -s -m 15 -o /dev/null "https://api.telegram.org/bot$token/sendMessage" --data-urlencode "chat_id=$chat" --data-urlencode "message_thread_id=$thread" --data-urlencode "text=$1"
    else
      curl -s -m 15 -o /dev/null "https://api.telegram.org/bot$token/sendMessage" --data-urlencode "chat_id=$chat" --data-urlencode "text=$1"
    fi
  done
}

# `landing-watch.sh notify «text»`: one message by the same route (deploy/landing-publish.sh uses it).
if [ "${1:-}" = "notify" ]; then send "${2:-}" deploy; exit 0; fi

# 1. Up, and our page
body=$(curl -s -m 20 -A "LuyChlat-landing-watch" -w '\n%{http_code}' "$URL" || printf '\n000')
code=$(printf '%s' "$body" | tail -n 1)
fails=$(cat "$STATE.fails" 2>/dev/null || echo 0)
paged=$(cat "$STATE.paged" 2>/dev/null || echo 0)
if [ "$code" = "200" ] && printf '%s' "$body" | grep -q "App Luy Chlat"; then
  [ "$paged" = "1" ] && send "✅ គេហទំព័រ luychlat.com ដំណើរការវិញហើយ។"
  echo 0 > "$STATE.fails"; echo 0 > "$STATE.paged"
else
  fails=$((fails + 1)); echo "$fails" > "$STATE.fails"
  if [ "$fails" -ge "$FAILS_TO_PAGE" ] && [ "$paged" != "1" ]; then
    send "🔴 គេហទំព័រ luychlat.com មិនដំណើរការ (HTTP $code) ជាង 15 នាទីហើយ។ អេប app.luychlat.com មិនពាក់ព័ន្ធទេ។"
    echo 1 > "$STATE.paged"
  fi
fi

# 1b. The server's certificates renew themselves (certbot); if that ever stops, say so 14 days ahead — not on the day.
#     Self-repair first (founder, 6/11/2026): one `certbot renew` a day is tried before anything is sent.
expiring() {
  soon=""
  for cert in /etc/letsencrypt/live/*/fullchain.pem; do
    [ -f "$cert" ] || continue
    openssl x509 -checkend 1209600 -noout -in "$cert" >/dev/null 2>&1 || soon="${soon:+$soon, }$(basename "$(dirname "$cert")")"
  done
}
expiring
if [ -n "$soon" ] && [ "$(cat "$STATE.renew-day" 2>/dev/null)" != "$(date -u +%F)" ] && command -v certbot >/dev/null 2>&1; then
  date -u +%F > "$STATE.renew-day"
  certbot renew --quiet >/dev/null 2>&1 && nginx -s reload >/dev/null 2>&1
  expiring
  [ -z "$soon" ] && echo "$(date -Is) certbot renew repaired the certificates" >> /var/log/luysmart-self-heal.log
fi
warned=$(cat "$STATE.cert" 2>/dev/null || echo "")
if [ -n "$soon" ] && [ "$warned" != "$soon" ]; then
  send "⚠️ វិញ្ញាបនបត្រ SSL ជិតផុតកំណត់ (តិចជាង 14 ថ្ងៃ)៖ $soon។ ការបន្តស្វ័យប្រវត្តិ (certbot) ប្រហែលមិនដំណើរការ — សូមពិនិត្យ៖ sudo certbot renew --dry-run"
fi
echo "$soon" > "$STATE.cert"

# 1c. The domains, once a day (founder, 27/10/2026 — «what matters is being reminded in time»): their expiry from the
#     .com registry (RDAP), a reminder at 60, 30, 14, 7, 3 and 1 day(s) before — each once.
DOMAINS=${DOMAINS:-"luychlat.com ibmserp.com"}
today=${TODAY:-$(date -u +%F)}
if [ "$(cat "$STATE.domains-day" 2>/dev/null)" != "$today" ]; then
  echo "$today" > "$STATE.domains-day"
  for domain in $DOMAINS; do
    expiry=$(curl -s -m 20 -H "Accept: application/rdap+json" "https://rdap.verisign.com/com/v1/domain/$domain" \
      | python3 -c 'import sys, json; print(next(e["eventDate"][:10] for e in json.load(sys.stdin)["events"] if e["eventAction"] == "expiration"))' 2>/dev/null)
    [ -n "$expiry" ] || continue
    left=$(( ( $(date -u -d "$expiry" +%s) - $(date -u -d "$today" +%s) ) / 86400 ))
    for mark in 1 3 7 14 30 60; do  # the nearest threshold first
      if [ "$left" -le "$mark" ]; then
        key="$STATE.domain-$domain-$expiry-$mark"
        if [ ! -f "$key" ]; then
          send "📅 រំលឹក៖ domain $domain ផុតកំណត់ក្នុង $left ថ្ងៃទៀត ($expiry)។ សូមឆែក Auto-renew និងកាតបង់ប្រាក់ ក្នុង Cloudflare › Domains › Registrations — បើផុត គេហទំព័រ អេប អ៊ីមែល និង Bot ឈប់ទាំងអស់។"
          : > "$key"
        fi
        break
      fi
    done
  done
fi

# 1c'. A disk filling up (founder, 6/11/2026 — self-repair first): at 80% the old Docker images and build cache (older
#      than 3 days — the live image and the last builds stay, for a rollback) are removed, never during a build; the app's
#      watchdog still pages at 85% if that was not enough. Every clean-up is logged, never sent.
used=$(df -P / | awk 'NR==2 { gsub("%", "", $5); print $5 }')
if [ "${used:-0}" -ge 80 ] && flock -n /tmp/luysmart-deploy.lock true 2>/dev/null && ! pgrep -f "[b]uild-apk" >/dev/null 2>&1; then
  docker image prune -af --filter "until=72h" >/dev/null 2>&1
  docker builder prune -af --filter "until=72h" >/dev/null 2>&1
  after=$(df -P / | awk 'NR==2 { gsub("%", "", $5); print $5 }')
  echo "$(date -Is) disk clean-up: ${used}% → ${after}%" >> /var/log/luysmart-self-heal.log
fi

# 1d. The nightly database backup (deploy/db-backup.sh) is no more than 26 hours old — a cron that stopped is caught.
last_ok=$(cat /var/lib/luysmart-backup/last-ok 2>/dev/null || echo "")
if [ -n "$last_ok" ]; then
  stale=$(cat "$STATE.backup" 2>/dev/null || echo 0)
  if [ $(( $(date +%s) - last_ok )) -gt 93600 ]; then
    [ "$stale" = "1" ] || { send "⚠️ Backup ទិន្នន័យអេប មិនបានធ្វើលើស 26 ម៉ោងហើយ។ សូមពិនិត្យ៖ sudo sh /opt/luysmart/deploy/db-backup.sh list"; echo 1 > "$STATE.backup"; }
  else
    [ "$stale" = "1" ] && send "✅ Backup ទិន្នន័យអេប ដំណើរការវិញហើយ។"
    echo 0 > "$STATE.backup"
  fi
fi

# 2. The published files, unchanged
[ -f "$MANIFEST" ] || exit 0
problem=""
if ! (cd "$SITE" && sha256sum --quiet -c "$MANIFEST" >/dev/null 2>&1); then problem="ឯកសារត្រូវបានកែ ឬបាត់"; fi
extra=$(cd "$SITE" && find . -type f | sed 's|^\./||' | sort | comm -23 - "$(dirname "$MANIFEST")/files.txt" | head -5)
[ -n "$extra" ] && problem="${problem:+$problem · }មានឯកសារថ្មីមិនស្គាល់៖ $(echo $extra)"
alerted=$(cat "$STATE.tamper" 2>/dev/null || echo 0)
if [ -n "$problem" ]; then
  if [ "$alerted" != "1" ]; then
    send "⚠️ ការព្រមានសុវត្ថិភាព៖ ឯកសារគេហទំព័រ luychlat.com ខុសពីកំណែដែលបានដាក់ផ្លូវការ — $problem។ បើមិនមែនបងកែទេ សូមដាក់កំណែត្រឹមត្រូវវិញ៖ sudo sh /opt/luysmart/deploy/landing-publish.sh"
    echo 1 > "$STATE.tamper"
  fi
else
  [ "$alerted" = "1" ] && send "✅ ឯកសារគេហទំព័រ luychlat.com ត្រឡប់ដូចកំណែផ្លូវការវិញហើយ។"
  echo 0 > "$STATE.tamper"
fi
