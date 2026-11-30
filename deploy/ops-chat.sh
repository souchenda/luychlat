#!/bin/sh
# «LCA Ops» (founder, 30/11/2026 — src/lib/ops-route.ts): where a system card goes once the founder sent /setopsgroup in his
# ops group — the Deploy card and the website card in «🚀 Deploy និងគេហទំព័រ», the watchers in «🩺 បញ្ហា និងសុខភាព Server».
# Sourced by deploy-notify.sh, landing-watch.sh, uptime-watch.sh and autobok-watch.sh.
#   ops_dest <deploy|alerts|reports> <DATABASE_URL>  → prints «chat_id thread» (thread may be empty); nothing when not set,
#   and the caller keeps its own recipients (nothing is lost before the group exists).
ops_dest() {
  [ -n "${2:-}" ] || return 0
  case "$1" in deploy|alerts|reports) ;; *) return 0 ;; esac
  docker run --rm -e DATABASE_URL="$2" -e PGCONNECT_TIMEOUT=15 postgres:17-alpine sh -c \
    "psql \"\$DATABASE_URL\" -X -A -t -q -F ' ' -c \"select ops_chat_id, coalesce(ops_topics->>'$1', '') from public.bot_config where id = 1 and ops_chat_id is not null\"" \
    2>/dev/null | head -1 | tr -d '\r'
}

# ops_split «chat thread» → sets OPS_CHAT and OPS_THREAD (empty when no topic).
ops_split() {
  OPS_CHAT=${1%% *}
  OPS_THREAD=""
  case "$1" in *" "*) OPS_THREAD=$(printf '%s' "${1#* }" | tr -d ' ') ;; esac
  case "$OPS_CHAT" in -[0-9]*) case "${OPS_CHAT#-}" in *[!0-9]*) OPS_CHAT="" ;; esac ;; *) OPS_CHAT="" ;; esac
  case "$OPS_THREAD" in *[!0-9]*) OPS_THREAD="" ;; esac
  # No group, no topic: a private chat never gets a thread id.
  [ -n "$OPS_CHAT" ] || OPS_THREAD=""
}
