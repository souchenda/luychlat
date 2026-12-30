// Server only: the daily market bulletin for the LuyChlat community channel / group.
import { longDate } from "@/lib/dates"
import { homeGreeting, isMeritDay } from "@/lib/holidays"
import { dictionaries, type Locale, type MessageKey } from "@/lib/i18n/dictionaries"
import { fuelLines } from "@/lib/bot/fuel"
import type { MarketLive } from "@/lib/market-calc"
import { currentMarket, hasLocalToday, syncMarket } from "@/lib/server/market-sync"
import { botDb, botKey, tg } from "@/lib/server/telegram-bot"
import { getChannelPostButtons } from "@/lib/server/channel-buttons"
import { logEvent } from "@/lib/server/events"
import { communityChannel, communityChannelConfigured, isCommunityChannel, islamicChannelConfigured, type FounderApproval } from "@/lib/server/channel"
import { islamicBulletinHtml, islamicMarket } from "@/lib/islamic/market"
import { nbcRatesBlock } from "@/lib/nbc-rates"
import { bulletinDecision, HELD_NOTE, isWeekday, shouldPollMarket, type BulletinDecision } from "@/lib/bulletin-timing"
import { compactFooter } from "@/lib/post-footer"
import { SITE_URL } from "@/lib/app-site"
import { holdForApproval } from "@/lib/server/scheduled-posts"
import { EVENING_RATES_WEEKDAYS } from "@/lib/scheduled-posts"
import { claimDaily } from "@/lib/server/claim-daily"
import { opsDests } from "@/lib/server/ops-group"

/**
 * Every morning @luychlat_bot posts one Khmer "daily market update" to the
 * community channel — TELEGRAM_COMMUNITY_CHAT_ID or TELEGRAM_COMMUNITY_CHANNEL_ID
 * (e.g. "@LuyChlatCommunity"; the bot must be an admin of the channel): date
 * and festival, NBC official rates with their "As of" day, Phnom Penh gold
 * counter prices per damlung and per chi (CSNJ via Oknha News, or an admin's
 * /setgold) and buttons to calculate with the bot and to open the app. Market data only
 * — no tips (founder's rule; tips stay in the app and the weekly digest). Since 21/10/2026 (the founder, replacing
 * the 08/10 «no fuel» rule) it also carries the MoC's current EA92 and diesel prices; a new MoC notice still gets
 * its own post when it comes out (moc-fuel-sync.ts).
 *
 * Timing (founder, 21/10/2026 — lib/bulletin-timing.ts): only with an NBC rate dated today — never yesterday's; from
 * 08:00 the market is fetched every 5 minutes and the bulletin goes out the minute today's rate and today's Phnom Penh
 * gold are in; at 10:00 with today's rate but not today's gold, the gold shows its own date; no rate for today by 10:00
 * → held (the founder told on a weekday). (07:00 morning tip and 20:00 check-in:
 * community-routine.ts.) In the evening (17:00–19:30), once NBC's
 * rate for the next working day is in, a short rates post follows. Skipped
 * when no channel is set. bot_claim_daily makes each once a day, also across
 * restarts.
 */

const JOB = "community-bulletin"
const EVENING_JOB = "community-nbc-evening"
const km = dictionaries.km

/** Now in Cambodia (no daylight saving): a Date whose local fields are Phnom Penh's. */
function phnomPenhNow() {
  const t = new Date(Date.now() + 7 * 3_600_000)
  return { date: new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), 12), hour: t.getUTCHours(), minute: t.getUTCMinutes(), day: t.toISOString().slice(0, 10) }
}


const kmDigits = (s: string) => s.replace(/\d/g, (d) => "០១២៣៤៥៦៧៨៩"[Number(d)])
const fmt = (n: number, digits = 0) => new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)

/** Gold prices in whole dollars, as Cambodian shops quote them. */
const fmtUsd = (n: number) => `$${fmt(n, 0)}`

/** The community channel, from either variable name. */

/** "• 1 USD = 4,057 ៛", per 1,000 / 100 units for small currencies ("• 1,000 VND = 157 ៛"). */
const rateLine = (code: string, v: number) => {
  const unit = v < 1 ? 1000 : v < 10 ? 100 : 1
  return `• ${fmt(unit)} ${code} = ${fmt(v * unit, v * unit >= 100 ? 0 : 2)} ៛`
}
const asOf = (iso: string) => kmDigits(iso.split("-").reverse().join("/"))

/** "🔄 ធ្វើបច្ចុប្បន្នភាព៖ ម៉ោង ១០:៥១" — on a post edited after fresher data came in. */
const PP_TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Phnom_Penh", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
const updatedLine = (at: Date) => `🔄 ធ្វើបច្ចុប្បន្នភាព៖ ម៉ោង ${kmDigits(PP_TIME.format(at))}`

/** Telegram HTML: text from data (a holiday's name) can't change the markup. */
const html = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

/** The approved rate block: flags and aligned columns in a monospaced block (Telegram HTML). */
/** The NBC table — one for both channels (lib/nbc-rates.ts: USD, THB, MYR, CNY, EUR, VND). */
const ratesBlock = (nbc: NonNullable<MarketLive["nbc"]>) => nbcRatesBlock(nbc)

/**
 * «• ហាងឆេងមាស ២៤K (ផ្សារភ្នំពេញ) ៖ ១ ជី ≈ $413 · ១ តម្លឹង ≈ $4,125» (founder, 21/10/2026): Cambodian units, from today's
 * Phnom Penh kilo gold — or, when it is over 3 days old, the international 24K reference, said so.
 */
export function goldBlock(market: MarketLive, today: string): string[] {
  const g = islamicMarket(market, today).gold
  if (!g) return []
  const where = g.source === "local" ? "ផ្សារភ្នំពេញ" : "តម្លៃយោងអន្តរជាតិ"
  // Not today's (the shops had not published by 10:00): its own date, never passed off as today's (21/10/2026).
  const dated = g.date && g.date !== today ? ` · តម្លៃថ្ងៃ ${asOf(g.date).split("/").slice(0, 2).join("/")}` : ""
  return ["", `🥇 <b>ហាងឆេងមាស ២៤K (${where}${dated})</b>`, `• ១ ជី ≈ ${fmtUsd(g.perChi)} · ១ តម្លឹង ≈ ${fmtUsd(g.perDamlung)}`]
}

/** The MoC's current retail prices (founder, 21/10/2026): EA92 and diesel per litre; an ended cycle says so. */
export function fuelBlock(market: MarketLive, today: string): string[] {
  const f = market.fuel
  if (!f?.regular || !f.diesel) return []
  return [
    "",
    "⛽ <b>តម្លៃប្រេងឥន្ធនៈ (ក្រសួងពាណិជ្ជកម្ម)</b>",
    `• សាំងធម្មតា (EA92) ៖ ${fmt(f.regular)} ៛/លីត្រ`,
    `• ម៉ាស៊ូត (Diesel) ៖ ${fmt(f.diesel)} ៛/លីត្រ`,
    ...(f.to < today ? ["ℹ️ តម្លៃវដ្តមុន — មិនទាន់មានសេចក្តីជូនដំណឹងថ្មីពីក្រសួងពាណិជ្ជកម្ម"] : []),
  ]
}

const cambodiaDay = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10)

const SIGNUP = "✨ ចុះឈ្មោះប្រើអេប លុយឆ្លាត ដោយឥតគិតថ្លៃ ដើម្បីទទួលបានមុខងារឆ្លាតៗជាច្រើនទៀត! 👇👇"

/**
 * 09:30 daily market post — the channel's one market template (Telegram HTML), the
 * same as the evening NBC post: date (and the day's holiday), NBC rates with flags in
 * aligned columns, the app's gold price per damlung, the free sign-up line.
 */
export function bulletinText(date: Date, market: MarketLive | null, updatedAt?: Date): string {
  const lines: string[] = ["📊 <b>ព័ត៌មានទីផ្សារប្រចាំថ្ងៃ</b>", `📅 ${html(longDate(date, "km", { khmerDigits: true }))}`]
  const greeting = homeGreeting(date)
  if (greeting.key !== "holiday.everyday") {
    const params = Object.fromEntries(Object.entries(greeting.params ?? {}).map(([k, v]) => [k, kmDigits(String(v))]))
    let text: string = km[greeting.key]
    for (const [k, v] of Object.entries(params)) text = text.replaceAll(`{${k}}`, v)
    lines.push(`${isMeritDay(greeting.key) ? "🙏" : "🎉"} ${html(text)}`)
  }
  const nbc = market?.nbc
  if (nbc) {
    lines.push("", `💵 <b>អត្រាប្តូរប្រាក់ផ្លូវការ (NBC)</b> · គិតត្រឹម ${asOf(nbc.date)}`, "", ratesBlock(nbc), "ℹ️ អត្រាចេញផ្សាយដោយ ធនាគារជាតិនៃកម្ពុជា")
  }
  // Gold in ជី and តម្លឹង, and the MoC fuel prices (founder, 21/10/2026).
  if (market) lines.push(...goldBlock(market, cambodiaDay(date)), ...fuelBlock(market, cambodiaDay(date)))
  lines.push("", SIGNUP, ...(updatedAt ? ["", updatedLine(updatedAt)] : []), "", compactFooter("community"))
  return lines.join("\n")
}

/**
 * Evening: NBC's rate for the next working day (published ~16:30), as Telegram
 * HTML — the rates in a monospaced block so the columns line up:
 *
 *   💵 អត្រាប្តូរប្រាក់ផ្លូវការ (NBC)
 *   📅 សម្រាប់ថ្ងៃទី 08/10/2026
 *   🇺🇸 1 USD       =  4,066 ៛
 *   🇻🇳 1,000 VND   =    158 ៛
 *   ℹ️ … ✨ sign up for the app
 */
export function eveningRatesText(market: MarketLive, updatedAt?: Date): string | null {
  const nbc = market.nbc
  if (!nbc) return null
  const lines = [
    "💵 <b>អត្រាប្តូរប្រាក់ផ្លូវការ (NBC)</b>",
    `📅 សម្រាប់ថ្ងៃទី ${nbc.date.split("-").reverse().join("/")}`,
    "",
    ratesBlock(nbc),
    "ℹ️ អត្រាចេញផ្សាយដោយ ធនាគារជាតិនៃកម្ពុជា",
    // Local anchor beside the rates: today's kilo gold (CSNJ / admin), when recent.
    ...goldLine(market),
    "",
    SIGNUP,
    ...(updatedAt ? ["", updatedLine(updatedAt)] : []),
  ]
  return lines.join("\n")
}

/** "🪙 មាសគីឡូ (០៧/១០)៖ $5,030 / តម្លឹង" — the local selling price per damlung, if from the last 3 days. */
function goldLine(market: MarketLive): string[] {
  const g = market.local_gold
  if (!g?.kilo?.sell) return []
  const age = (Date.now() - Date.parse(`${g.date}T12:00:00+07:00`)) / 86_400_000
  if (!(age < 3)) return []
  const [, m, d] = g.date.split("-")
  return [`🪙 មាសគីឡូ (${kmDigits(`${d}/${m}`)})៖ $${fmt(g.kilo.sell)} / តម្លឹង`]
}

/**
 * Posts a market update and removes the previous one, so the channel never
 * shows outdated rates: the new post goes out first, then the old one is
 * deleted (a failure there — already deleted by hand, too old — is ignored).
 * The last post's id is kept in the database (survives restarts).
 */
async function postReplacing(chat: string, payload: Record<string, unknown>, kind: "bulletin" | "evening" = "bulletin") {
  const res = await tg<{ message_id: number }>("sendMessage", { chat_id: chat, ...payload })
  if (!res.ok || !res.result) return res
  const db = botDb()
  try {
    const { data } = await db.rpc("bot_kv_get", { p_key: botKey(), p_name: "community_posts" })
    const last = data as { chat?: string; message_id?: number } | null
    if (last?.message_id && last.chat === chat && last.message_id !== res.result.message_id) {
      const del = await tg("deleteMessage", { chat_id: chat, message_id: last.message_id })
      if (!del.ok) logEvent("warn", "bulletin", `Could not delete the previous post (${del.description ?? "unknown"}) — continuing`, { fold: true })
    }
  } catch {
    // Never let the clean-up stop the update.
  }
  const day = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)
  await db.rpc("bot_kv_set", {
    p_key: botKey(),
    p_name: "community_posts",
    p_value: { chat, message_id: res.result.message_id, at: new Date().toISOString(), kind, day, sig: String(payload.text ?? "") },
  })
  return res
}


/** The app's public address: PUBLIC_URL, else the origin of the bot's webhook. */
export async function appUrl(): Promise<string | null> {
  const fromEnv = process.env.PUBLIC_URL?.trim()
  if (fromEnv) return fromEnv.replace(/\/$/, "")
  const info = await tg<{ url?: string }>("getWebhookInfo", {})
  try {
    return info.result?.url ? new URL(info.result.url).origin : null
  } catch {
    return null
  }
}

let lastMarketPoll = 0

/**
 * Today's market for the bulletins (founder, 21/10/2026 — lib/bulletin-timing.ts): from 08:00 it is fetched again every
 * 5 minutes while today's NBC rate or today's gold is not in, and the minute's decision is taken on it.
 */
async function bulletinNow(now: ReturnType<typeof phnomPenhNow>): Promise<{ market: MarketLive | null; decision: BulletinDecision }> {
  const minutes = now.hour * 60 + now.minute
  let market = await currentMarket()
  if (shouldPollMarket({ minutes, today: now.day, nbcDate: market?.nbc?.date, goldDate: market?.local_gold?.date, lastPollAt: lastMarketPoll, now: Date.now() })) {
    lastMarketPoll = Date.now()
    market = (await syncMarket(true)) ?? market
  }
  const decision = bulletinDecision({ minutes, today: now.day, nbcDate: market?.nbc?.date, goldDate: market?.local_gold?.date })
  if (decision === "hold") await tellHeld(now.day, market?.nbc?.date ?? null)
  return { market, decision }
}

/** A weekday with no NBC rate of its own by 10:00: the founder is told once (both bulletins share the claim). */
async function tellHeld(day: string, nbcDate: string | null) {
  if (!isWeekday(day)) return // a weekend never has a rate of its own — nothing to report
  const { data: claimed } = await claimDaily("bulletin-held", day)
  if (claimed !== true) return
  let sent = 0
  for (const dest of await opsDests("alerts")) if ((await tg("sendMessage", { ...dest, text: HELD_NOTE })).ok) sent++
  logEvent("warn", "bulletin", `Bulletins held ${day}: no NBC rate for today by 10:00 (latest ${nbcDate ?? "none"}) — founder told in ${sent} chat(s)`)
}

/** Called every minute by the dispatcher; posts once a day (see the timing above and lib/bulletin-timing.ts). */
export async function sendCommunityBulletin(): Promise<boolean> {
  if (!communityChannelConfigured()) return false
  const now = phnomPenhNow()
  await maybeSendEveningRates(now)
  // Only today's NBC rate, never yesterday's (founder, 21/10/2026): out the minute today's rate and gold are in.
  const { market, decision } = await bulletinNow(now)
  if (decision !== "publish") return false
  const { data: claimed } = await claimDaily(JOB, now.day)
  if (claimed !== true) return false
  // A factual feed: created approved, published a minute later; the founder's preview can still ❌ it (founder,
  // 19/10/2026 — scheduled-posts.ts, AUTO_PUBLISH_KINDS).
  await holdForApproval("BULLETIN", now.day, { day: now.day })
  logEvent("info", "bulletin", `Daily bulletin ready (NBC ${market?.nbc?.date}) — publishes automatically in a minute${hasLocalToday(market) ? "" : " (today's gold not in by 10:00 — shown with its date)"}`)
  return true
}

// ─── The Islamic market bulletin for @LuyChlatIslamic (founder, 20/10/2026) ─────────────────────────────────────────
// The same timing as the general bulletin (lib/bulletin-timing.ts: today's NBC rate only, out the minute it and today's
// gold are in, from 08:00), its own daily claim, a factual feed (AUTO_PUBLISH_KINDS): created approved, published a
// minute later to the Islamic channel only — the general channel never gets it (lib/islamic-channel.ts channelFor).
const ISLAMIC_JOB = "islamic-bulletin"

export async function sendIslamicBulletin(): Promise<boolean> {
  if (!islamicChannelConfigured()) return false
  const now = phnomPenhNow()
  const { market, decision } = await bulletinNow(now)
  if (decision !== "publish" || !market?.nbc?.usd_khr) return false
  const { data: claimed } = await claimDaily(ISLAMIC_JOB, now.day)
  if (claimed !== true) return false
  await holdForApproval("ISLAMIC_BULLETIN", now.day, { day: now.day })
  logEvent("info", "bulletin", "Islamic market bulletin ready for @LuyChlatIslamic — publishes automatically in a minute")
  return true
}

/** The Islamic bulletin's text now (HTML), with the Hijri and Khmer dates given; null without an NBC rate. */
export async function islamicBulletinText(hijri: string, gregorian: string): Promise<string | null> {
  let market = await currentMarket()
  if (!market || Date.now() - Date.parse(market.fetched_at) > 2 * 3_600_000) market = (await syncMarket(true)) ?? market
  return islamicBulletinHtml(islamicMarket(market, phnomPenhNow().day), { hijri, gregorian, appUrl: (await appUrl()) ?? SITE_URL })
}

/** The post's text as it would go out now — the preview (BULLETIN: the daily bulletin; RATES: the evening NBC rates). */
export async function bulletinPreview(kind: "BULLETIN" | "RATES"): Promise<string> {
  const market = await currentMarket()
  if (!market) return "—"
  const text = kind === "RATES" ? eveningRatesText(market) : bulletinText(phnomPenhNow().date, market)
  return text ?? "—"
}

/** An APPROVED bulletin / evening rates post, with the freshest data, replacing the previous one; its message id. */
export async function publishBulletin(approval: FounderApproval, kind: "BULLETIN" | "RATES"): Promise<number | null> {
  const chat = communityChannel(approval)
  if (!chat) return null
  let market = await currentMarket()
  if (!market || Date.now() - Date.parse(market.fetched_at) > 2 * 3_600_000) market = (await syncMarket(true)) ?? market
  if (!market) return null
  const text = kind === "RATES" ? eveningRatesText(market) : bulletinText(phnomPenhNow().date, market)
  if (!text) return null
  const res = await postReplacing(chat, { text: text.slice(0, 4000), parse_mode: "HTML", disable_web_page_preview: true, ...(await getChannelPostButtons()) }, kind === "RATES" ? "evening" : "bulletin")
  logEvent(res.ok ? "info" : "error", "bulletin", res.ok ? `Approved ${kind.toLowerCase()} posted to ${chat}` : `Approved ${kind.toLowerCase()} failed: ${res.description ?? "unknown"}`)
  return res.ok && res.result ? res.result.message_id : null
}

type PostedRecord = { chat?: string; message_id?: number; at?: string; kind?: "bulletin" | "evening"; day?: string; sig?: string }

/**
 * Called every minute: today's market post in the channel always shows the
 * same verified data as the app. When the rates, gold or fuel behind it
 * changed (a fresher NBC rate, today's gold, /setfuel…), the post is edited in
 * place — same buttons — with "🔄 ធ្វើបច្ចុប្បន្នភាព៖ ម៉ោង …". `sig` is the post's
 * text without that line, so nothing is edited when nothing changed.
 */
export async function syncCommunityPost(): Promise<"edited" | "same" | "none"> {
  const db = botDb()
  const { data } = await db.rpc("bot_kv_get", { p_key: botKey(), p_name: "community_posts" })
  const post = data as PostedRecord | null
  const now = phnomPenhNow()
  // Only today's post (yesterday's evening post is replaced by this morning's bulletin anyway).
  const postDay = post?.day ?? (post?.at ? phnomPenhDay(post.at) : null)
  // Only the approved post itself, in the community channel (an edit of a post the founder approved).
  if (!post?.message_id || !post.chat || !isCommunityChannel(post.chat) || postDay !== now.day) return "none"
  const chat = post.chat
  const market = await currentMarket()
  if (!market) return "none"
  const kind = post.kind ?? "bulletin"
  const fresh = kind === "evening" ? eveningRatesText(market) : bulletinText(now.date, market)
  if (!fresh || fresh === post.sig) return "same"
  const at = new Date()
  const text = (kind === "evening" ? eveningRatesText(market, at) : bulletinText(now.date, market, at))!.slice(0, 4000)
  const res = await tg("editMessageText", {
    chat_id: chat,
    message_id: post.message_id,
    text,
    disable_web_page_preview: true,
    parse_mode: "HTML",
    ...(await getChannelPostButtons()),
  })
  // "message is not modified" also means it already shows this.
  if (!res.ok && !/not modified/i.test(res.description ?? "")) {
    logEvent("error", "bulletin", `Updating the channel post failed: ${res.description ?? "unknown"}`, { fold: true })
    return "none"
  }
  await db.rpc("bot_kv_set", { p_key: botKey(), p_name: "community_posts", p_value: { ...post, kind, day: now.day, sig: fresh, updated_at: at.toISOString() } })
  logEvent("info", "bulletin", `Channel ${kind} post updated with the latest verified data`)
  return "edited"
}

/** The Cambodian day of an ISO time. */
const phnomPenhDay = (iso: string) => new Date(Date.parse(iso) + 7 * 3_600_000).toISOString().slice(0, 10)

/** 17:00–19:30: once NBC's next-working-day rate is in, post it (once a day). */
async function maybeSendEveningRates(now: ReturnType<typeof phnomPenhNow>) {
  // Friday only (founder, 28/10/2026 — EVENING_RATES_WEEKDAYS): Monday's rate before the weekend; the other days the
  // 08:00 bulletin carries the same rate the next morning.
  if (!EVENING_RATES_WEEKDAYS.includes(now.date.getDay())) return
  if (now.hour < 17 || now.hour > 19 || (now.hour === 19 && now.minute > 30)) return
  const market = await currentMarket()
  if (!market?.nbc || market.nbc.date <= now.day) return
  const text = eveningRatesText(market)
  if (!text) return
  const { data: claimed } = await claimDaily(EVENING_JOB, now.day)
  if (claimed !== true) return
  await holdForApproval("RATES", now.day, { day: now.day })
  logEvent("info", "bulletin", `Evening NBC rates (as of ${market.nbc.date}) ready — publishes automatically in a minute`)
}

/**
 * /market in the bot: the whole snapshot in one message — NBC rates (with the
 * As-of day), gold (local CSNJ kilo / jewelry per damlung and per chi when
 * recent, plus the world 24K / 18K reference) and MoC fuel & gas.
 */
export function marketSnapshotText(market: MarketLive | null, locale: Locale, today: string): string {
  const km = locale === "km"
  const t = (key: MessageKey, params?: Record<string, string | number>) =>
    Object.entries(params ?? {}).reduce((text, [k, v]) => text.replaceAll(`{${k}}`, String(v)), dictionaries[locale][key] as string)
  const d = (s: string) => (km ? kmDigits(s) : s)
  const lines = [t("bot.marketTitle")]
  const nbc = market?.nbc
  if (nbc) {
    lines.push("", t("bot.marketNbc", { date: d(nbc.date.split("-").reverse().join("/")) }))
    // Only the dollar when the others are of an older day (lib/nbc-rates.ts).
    const usdOnly = Boolean(nbc.others_date && nbc.others_date !== nbc.date)
    for (const code of usdOnly ? ["USD"] : ["USD", "CNY", "EUR", "VND", "MYR", "THB"]) {
      const v = nbc.khr_per[code]
      if (v) lines.push(rateLine(code, v))
    }
  }
  const local = market?.local_gold && Date.parse(`${today}T00:00:00Z`) - Date.parse(`${market.local_gold.date}T00:00:00Z`) <= 3 * 86_400_000 ? market.local_gold : null
  if (local) {
    lines.push("", t("bot.marketLocalGold", { date: d(local.date.split("-").reverse().join("/")) }))
    lines.push(`• ${t("bot.goldKilo")}: ${t("bot.marketSellBuy", { sell: fmtUsd(local.kilo.sell), buy: fmtUsd(local.kilo.buy) })} · ${t("bot.marketPerChi", { sell: fmtUsd(local.kilo.sell / 10), buy: fmtUsd(local.kilo.buy / 10) })}`)
    if (local.jewelry) lines.push(`• ${t("bot.goldJewelry")}: ${t("bot.marketSellBuy", { sell: fmtUsd(local.jewelry.sell), buy: fmtUsd(local.jewelry.buy) })} · ${t("bot.marketPerChi", { sell: fmtUsd(local.jewelry.sell / 10), buy: fmtUsd(local.jewelry.buy / 10) })}`)
  }
  const ref = market?.gold?.reference
  if (ref?.GOLD_24K || ref?.GOLD_18K) {
    lines.push("", t("bot.marketWorldGold"))
    if (ref.GOLD_24K) lines.push(`• 24K: ${fmtUsd(ref.GOLD_24K)} · ${t("bot.marketChi", { price: fmtUsd(ref.GOLD_24K / 10) })}`)
    if (ref.GOLD_18K) lines.push(`• 18K: ${fmtUsd(ref.GOLD_18K)} · ${t("bot.marketChi", { price: fmtUsd(ref.GOLD_18K / 10) })}`)
  }
  if (market?.fuel) lines.push("", ...fuelLines(market.fuel, t, today, locale))
  if (lines.length === 1) lines.push("", t("bot.rateNone"))
  lines.push("", t("bot.marketCta"))
  return lines.join("\n")
}
