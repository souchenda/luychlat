// Security hardening (founder, 30/12/2026 — the security-auditor's findings). Each fix locked here.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8")
const SQL = read("supabase/migrations/20270316000000_security_hardening.sql")
const fn = (name: string) => {
  const start = SQL.indexOf(`create or replace function public.${name}(`)
  assert.ok(start >= 0, name)
  return SQL.slice(start, SQL.indexOf("$$;", SQL.indexOf("as $$", start)))
}

test("password reset: 10 wrong codes per account in 24 hours, across every code, then locked", () => {
  assert.match(fn("reset_wrong_24h"), /sum\(r\.attempts\)[\s\S]*interval '24 hours'/)
  assert.match(fn("reset_wrong_cap"), /select 10\b/)
  const verify = fn("reset_verify_code")
  // Checked before the code is looked at: even the right code is refused while locked.
  assert.ok(verify.indexOf("reset_wrong_24h(uid) >= public.reset_wrong_cap()") < verify.indexOf("select * into r"))
  assert.match(verify, /attempts = attempts \+ 1[\s\S]*insert into public\.reset_lock_alerts/)
  assert.match(fn("bot_reset_start"), /recent >= 3 or public\.reset_wrong_24h\(uid\) >= public\.reset_wrong_cap\(\)[\s\S]*'rate_limited'/)
  assert.match(SQL, /grant execute on function %s to anon, authenticated[\s\S]*'public\.reset_verify_code\(text, text\)'|'public\.reset_verify_code\(text, text\)'[\s\S]*grant execute on function %s to anon, authenticated/)
  assert.match(SQL, /revoke all on public\.reset_lock_alerts from anon, authenticated/)
})

test("the owner is told on Telegram, once a day, and the dispatcher counts who received it", () => {
  assert.match(SQL, /primary key \(user_id, day\)/)
  assert.match(fn("bot_reset_lock_alerts_pending"), /perform public\.require_bot\(p_key\)[\s\S]*for update skip locked/)
  const flush = read("src/lib/server/reset-alerts.ts")
  assert.match(flush, /tr\(lang, "bot\.resetLocked"\)/)
  assert.match(flush, /delivered to \$\{reached\}\/\$\{rows\.length\}/)
  assert.match(read("src/lib/server/bot-dispatch.ts"), /await flushResetLockAlerts\(\)/)
  for (const p of ["src/lib/i18n/dictionaries.ts", "src/lib/i18n/zh.ts"]) assert.match(read(p), /"bot\.resetLocked":/)
  assert.equal(read("src/lib/i18n/dictionaries.ts").match(/"bot\.resetLocked":/g)?.length, 2)
})

test("a reset password needs 8 characters, in the database and in the form", () => {
  assert.match(fn("reset_set_password"), /length\(p_password\), 0\) < 8 or length\(p_password\) > 72/)
  assert.match(read("src/components/auth/password-hint.tsx"), /export const RESET_MIN_PASSWORD = 8/)
  const form = read("src/components/auth/telegram-reset.tsx")
  assert.match(form, /password\.length < RESET_MIN_PASSWORD/)
  assert.match(form, /<PasswordHint password=\{password\} min=\{RESET_MIN_PASSWORD\} \/>/)
})

test("admin_set_bot (the bot key every bot_* function trusts) is super admin only", () => {
  assert.match(fn("admin_set_bot"), /perform public\.require_super_admin\(\);/)
  assert.doesNotMatch(fn("admin_set_bot"), /require_admin\(\)/)
})

test("a goal's cover must be the member's own upload", () => {
  const g = fn("guard_goal_cover")
  assert.match(g, /if uid is null or new\.cover_path is null then/)
  assert.match(g, /split_part\(new\.cover_path, '\/', 1\) <> uid::text/)
  assert.match(SQL, /before insert or update of cover_path on public\.wallets_accounts/)
  // The app writes covers as <uid>/<file>.
  assert.match(read("src/lib/goal-cover.ts"), /\$\{userId\}\//)
})

test("/api/auth/reset limits by the real visitor IP, not a forgeable X-Forwarded-For", () => {
  const route = read("src/app/api/auth/reset/route.ts")
  assert.match(route, /const ip = clientIp\(request\)/)
  assert.doesNotMatch(route, /headers\.get\("x-forwarded-for"\)/)
})

test("/api/telegram relays only for a signed-in member", () => {
  const route = read("src/app/api/telegram/route.ts")
  const auth = route.indexOf("auth.getUser()")
  assert.ok(auth > 0 && auth < route.indexOf("callTelegram(input.botToken"))
  assert.match(route, /if \(!auth\.user\) return NextResponse\.json\(\{ ok: false, error: "unauthorized" \}, \{ status: 401 \}\)/)
})

// «✅ គឺខ្ញុំ — ផ្ញើកូដថ្មី» (founder, 31/12/2026 — review: the 10-wrong lock was a cheap way to lock a member out daily).
const UNLOCK = read("supabase/migrations/20270318000000_reset_unlock.sql")
const ufn = (name: string) => {
  const start = UNLOCK.search(new RegExp(`create (or replace )?function public\\.${name}\\(`))
  assert.ok(start >= 0, name)
  return UNLOCK.slice(start, UNLOCK.indexOf("$$;", UNLOCK.indexOf("as $$", start)))
}

test("reset unlock: only the account's linked chat, within a day, once — then wrong codes before it stop counting", () => {
  const unlock = ufn("bot_reset_unlock")
  assert.match(unlock, /require_bot\(p_key\)/)
  assert.match(unlock, /sent_at > now\(\) - interval '24 hours'/)
  assert.match(unlock, /link\.chat_id <> p_chat_id[\s\S]*'gone'/)
  // Once: the alert row goes (so a later lock alerts again), the old codes are void, a fresh one is for this chat.
  assert.match(unlock, /delete from public\.reset_lock_alerts/)
  assert.match(unlock, /insert into public\.password_resets \(user_id, link_token, chat_id, code_hash, code_expires_at\)[\s\S]*p_chat_id/)
  assert.match(ufn("reset_wrong_24h"), /greatest\([\s\S]*reset_unlocks/)
  assert.match(ufn("bot_reset_lock_alerts_pending"), /unlock_token = coalesce\(a\.unlock_token, encode\(extensions\.gen_random_bytes\(16\), 'hex'\)\)/)
})

test("reset unlock: the alert carries the button, the webhook routes it, private chats only", async () => {
  const { isResetUnlockCallback } = await import("./server/reset-alerts")
  assert.equal(isResetUnlockCallback(`rl:${"a".repeat(32)}`), true)
  assert.equal(isResetUnlockCallback("rl:short"), false)
  assert.equal(isResetUnlockCallback(undefined), false)
  const src = read("src/lib/server/reset-alerts.ts")
  assert.match(src, /callback_data: `\$\{UNLOCK_PREFIX\}\$\{r\.unlock_token\}`/)
  assert.match(src, /chat\.type !== "private"/)
  assert.match(read("src/app/api/telegram/webhook/route.ts"), /isResetUnlockCallback\(update\.callback_query\.data\)\) \{[\s\S]{0,120}handleResetUnlockCallback/)
})
