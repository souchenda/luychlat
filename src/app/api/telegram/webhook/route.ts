import { timingSafeEqual } from "crypto"
import { readFile } from "node:fs/promises"
import path from "node:path"

import { after, NextResponse } from "next/server"

import type { Locale } from "@/lib/i18n/dictionaries"
import { asksForBalance, botContext, contextLocale, handleCallback, handleEntryMessage, handleVoiceMessage, isRouting, marketAnswer, sendCarReport } from "@/lib/server/bot-commands"
import { botDb, botKey, sendText, SIGNATURE, tg, tr, webhookSecret } from "@/lib/server/telegram-bot"
import { currentMarket, phnomPenhToday, setFuelPrices, setManualGold, setManualRate } from "@/lib/server/market-sync"
import { parseSetFuel, parseSetRate } from "@/lib/market-calc"
import { fuelLines } from "@/lib/bot/fuel"
import { isInvoiceRequest } from "@/lib/bot/parse-invoice"
import { transcriptionProvider } from "@/lib/server/transcribe"
import { parseSetGold, plausible } from "@/lib/local-gold"
import { logEvent } from "@/lib/server/events"
import { sendDigestNow } from "@/lib/server/weekly-digest"
import { sendCfoNow } from "@/lib/server/cfo-brief"
import { handleInvoiceCallback, handleInvoiceMessage, isInvoiceCallback } from "@/lib/server/invoice-bot"
import { handleKhqrDebtCallback, isKhqrDebtCallback } from "@/lib/server/khqr-debt-bot"
import { handleDuplicateCallback, isDuplicateCallback } from "@/lib/server/entry-card"
import { handleSalarySavingCallback, isSalarySavingCallback } from "@/lib/server/salary-saving-bot"
import { asksWhoOwesMe, awaitingAiQuestion, handleAiQuestion, isAiQuestion } from "@/lib/server/ai-bot"
import { sendNssfInfo } from "@/lib/server/nssf-bot"
import { bestPhoto, handlePoolGroupCommand, handlePoolPhotoReply } from "@/lib/server/pool-bot"
import { handleBankAlert, handleBankUndoCallback, isBankUndo } from "@/lib/server/bank-alert-bot"
import { isHeldCallback, isHeldDismissCallback } from "@/lib/bot/held"
import { handleHeldCallback, handleHeldDismiss } from "@/lib/server/held-bot"
import { parseBankAlert } from "@/lib/bot/bank-alert"
import { photoRoute } from "@/lib/bot/photo-route"
import { isGiftMessage } from "@/lib/bot/parse-gift"
import { handleGiftCallback, handleGiftLookup, handleGiftMessage, isGiftCallback } from "@/lib/server/gift-bot"
import { botFeatures, featureOk, KEYBOARD_OFF, menuCommand, menuFor } from "@/lib/server/bot-menu"
import { appUrl, marketSnapshotText } from "@/lib/server/community-bulletin"
import { unsafeByName } from "@/lib/reconcile/file-safety"
import { handleNoteReply, handlePrivatePhoto, handleSlipCallback, isSlipCallback } from "@/lib/server/slip-bot"
import { handleErpDrawCallback, isErpDrawCallback } from "@/lib/server/erp-draw-bot"
import { handleTipCallback, handleTipEditText, handleTipReply, isTipCallback, sendPosterPhoto } from "@/lib/server/tip-bot"
import { editCardByReply, editLatestCardByPaste, handleScheduledPostCallback, isScheduledPostCallback } from "@/lib/server/scheduled-posts"
import { handleNasheedCallback } from "@/lib/server/nasheed-review"
import { isNasheedCallback } from "@/lib/nasheed"
import { handleAccountCallback, handleAccountGoalReply } from "@/lib/server/account-bot"
import { handleResetUnlockCallback, isResetUnlockCallback } from "@/lib/server/reset-alerts"
import { isAccountCallback } from "@/lib/bot/account-intake"
import { isDebtLinkCallback } from "@/lib/bot/debt-match"
import { handleDebtLinkCallback } from "@/lib/server/debt-link-bot"
import { handlePosterCallback, isPosterCallback, sendFestivalPoster } from "@/lib/server/festival-poster"
import { handleGroupSlip, handleGroupSlipCallback, isGroupSlipCallback } from "@/lib/server/biz-slip-bot"
import { handleBillKhqrCallback, handleEacNotice, isBillKhqrCallback, sendBillsOverview } from "@/lib/server/bill-bot"
import { parseEacNotice } from "@/lib/eac"
import { handlePoolFlowCallback, handlePoolSlip, handlePoolSpendText, isPoolFlowCallback } from "@/lib/server/pool-flow"
import { noteGroupJoined, noteGroupLeft, noteGroupSeen } from "@/lib/server/group-guard"
import { handleBizGroupCommand, handleKhqrGroupMessage } from "@/lib/server/biz-group-bot"
import { handleSetApprovalGroup, isSetApprovalGroupCommand } from "@/lib/server/approval-group"
import { isSetOpsGroupCommand } from "@/lib/ops-route"
import { handleSetOpsGroup } from "@/lib/server/ops-group"
import { duaWantsAudio, handleDuaAudio, handleDuaCallback, handleSetDua, type DuaIncoming } from "@/lib/server/dua-audio-bot"
import { isDuaCallback, isSetDuaCommand } from "@/lib/dua-audio"
import { handlePlaceReviewCallback, isPlaceReviewCallback } from "@/lib/server/place-alerts"
import { handleApproverCommand, isApproverCommand } from "@/lib/server/co-approvers"
import { handleAtmCommand, handleAtmLocation } from "@/lib/server/atm-bot"
import { handleAtmReportCallback, handleReportLocation, handleReportNote, isAtmReportCallback } from "@/lib/server/atm-report"
import { GATE_ALERT, gateDecision, gateKeyboard, gateMessage, isAppDeepLink, SHARE_GUIDE, welcomeCaption } from "@/lib/bot/gate"
import { signUpByContact } from "@/lib/server/telegram-signup"
import { SIGNUP_NUDGE, wantsWelcome } from "@/lib/telegram-signup"
import { handleFuelNoticePhoto, isFuelNoticePhoto } from "@/lib/server/moc-fuel-sync"
import { isSpecialCommand, SPECIAL_HELP } from "@/lib/special-event"
import { isFirstStepsCallback } from "@/lib/support-bot"
import { guardDiscussionMessage, guardReaction, type ReactionUpdate } from "@/lib/server/channel-guard"
import type { Entity } from "@/lib/bot/channel-guard"

/**
 * Updates from Telegram for the official bot. Telegram sends the secret we
 * registered with setWebhook in a header; anything else is rejected.
 *   /start <code>  link this chat to the LuyChlat account that made the code
 *   /start, /help  how to connect
 *   /stop          unlink
 *   anything else  from a linked chat: an expense / income / debt payment to
 *                  confirm with ✅ / ❌ (PRO, opt-in; see bot-commands.ts)
 *   voice note     the same, after speech-to-text
 *   file           never downloaded: statements are imported in the app (read
 *                  on the phone). Programs / macro files get a security
 *                  warning and a security event; repeat senders are ignored.
 * Only private chats are handled. Always answers 200 so Telegram doesn't retry.
 */
export const runtime = "nodejs"

type Update = {
  callback_query?: Parameters<typeof handleCallback>[0]
  /** The bot's own membership changed (added to / removed from a group). */
  my_chat_member?: {
    chat: { id: number; type: string }
    from?: { language_code?: string }
    new_chat_member?: { status?: string }
  }
  message?: {
    text?: string
    caption?: string
    photo?: { file_id: string; file_unique_id?: string; width?: number; file_size?: number }[]
    message_id?: number
    reply_to_message?: { message_id: number; from?: { id?: number; is_bot?: boolean; first_name?: string; last_name?: string; username?: string } }
    voice?: { file_id: string; duration?: number; file_size?: number }
    document?: { file_id?: string; file_name?: string; mime_type?: string; file_size?: number }
    /** An audio file (MP3 / M4A) — a du'a recording from the super admin (/setdua). */
    audio?: { file_id: string; mime_type?: string; file_size?: number; duration?: number }
    /** Shared with a «📱 share my number» button: the password reset, or signing up / in through the bot. */
    contact?: { phone_number: string; user_id?: number }
    /** Shared with the "📍 my location" button (/atm). */
    location?: { latitude: number; longitude: number }
    chat: { id: number; type: string; title?: string; is_forum?: boolean }
    from?: { id?: number; is_bot?: boolean; username?: string; first_name?: string; last_name?: string; language_code?: string }
    /** Links and formatting (the channel guard reads hidden text links). */
    entities?: Entity[]
    caption_entities?: Entity[]
    /** A channel post Telegram copied into its discussion group. */
    is_automatic_forward?: boolean
    sender_chat?: { id: number }
    /** Where a forwarded message came from (an MoC notice forwarded from @mocnewsfeed). */
    forward_origin?: { type?: string; chat?: { username?: string } }
    forward_from_chat?: { username?: string }
  }
  /** An edited message — only the discussion-group guard reads it (a link added after posting). */
  edited_message?: Update["message"]
  /** A reaction changed in a group (the discussion-group guard). */
  message_reaction?: ReactionUpdate
}

/** "📖 User manual: https://…/guide" under the help texts (nothing when the address is unknown). */
async function guideLine(lang: Locale) {
  const url = await appUrl()
  return url ? `\n\n${tr(lang, "bot.guideLine", { url: `${url}/guide` })}` : ""
}

// Groups: the privacy note at most once per 10 minutes per group (no spam).
const groupNoticeAt = new Map<number, number>()

/**
 * In a group the bot only answers public market questions (/rate, /gold,
 * /fuel, /gas). Anything personal — logging, balances, /digest, /nssf, … —
 * gets a short note pointing to the private chat, never data. Plain chatter
 * is ignored.
 */
async function handleGroupMessage(
  chatId: number,
  text: string,
  lang: Locale,
  fromId?: number,
  photo?: { fileId: string | null; replyTo: number | null; uniqueId?: string | null; messageId?: number; fromName?: string },
  title?: string,
  forum = false,
) {
  // Track the group (it is left after 10 minutes without an active pool or business linked).
  await noteGroupSeen(chatId).catch(() => null)
  // A KHQR payment notification (ACLEDA / ABA PayWay) in a business-linked group: Sales income, in real time.
  if (await handleKhqrGroupMessage(chatId, text, lang)) return
  const command = text.trim().split(/\s+/, 1)[0] ?? ""
  // A receipt photo sent as a reply to the bot's expense card (the keeper only).
  if (!command.startsWith("/") && photo?.fileId && photo.replyTo) {
    await handlePoolPhotoReply(chatId, fromId, photo.replyTo, photo.fileId, lang)
    return
  }
  // A bank slip from a group admin in a business group: recorded straight into the business.
  if (!command.startsWith("/") && photo?.fileId && fromId && photo.messageId) {
    const handled = await handleGroupSlip(chatId, {
      fileId: photo.fileId,
      fileUniqueId: photo.uniqueId ?? null,
      messageId: photo.messageId,
      fromId,
      fromName: photo.fromName || "Admin",
      caption: text.trim() || null,
    })
    if (handled) return
    // A shared pool's group: a payment slip (→ which share?) or the keeper's spending slip.
    if (await handlePoolSlip(chatId, { fileId: photo.fileId, fileUniqueId: photo.uniqueId ?? null, messageId: photo.messageId, fromId, caption: text.trim() || null })) return
  }
  // The pool keeper's plain "ទិញផ្លែឈើ 40,000៛" (no /spend needed).
  if (!command.startsWith("/") && !photo?.fileId && fromId && (await handlePoolSpendText(chatId, fromId, text))) return
  if (!command.startsWith("/")) return
  // A super admin makes this group the content approval room («LCA Approval», founder 19/10/2026).
  if (isSetApprovalGroupCommand(command)) {
    await handleSetApprovalGroup(chatId, fromId, title, lang)
    return
  }
  // A super admin makes this group «LCA Ops»: the system's messages, one topic per kind (founder, 30/11/2026).
  if (isSetOpsGroupCommand(command)) {
    await handleSetOpsGroup(chatId, fromId, title, forum)
    return
  }
  // A business KHQR group: /biz, /biz link CODE.
  if (await handleBizGroupCommand(chatId, fromId, text, title, lang)) return
  // A shared pool the keeper linked to this group: /pool, /fund, /trip, /spend (with a photo too), /pool link CODE.
  if (await handlePoolGroupCommand(chatId, fromId, text, lang, photo?.fileId ?? null)) return
  if (/^\/(rate|gold)(@\w+)?$/i.test(command)) {
    const answer = await marketAnswer(text, lang)
    if (answer) await sendText(chatId, answer)
    return
  }
  if (/^\/atm(@\w+)?$/i.test(command)) {
    await handleAtmCommand(chatId, text.trim().replace(/^\S+\s*/, ""))
    return
  }
  if (/^\/market(@\w+)?$/i.test(command)) {
    await sendText(chatId, marketSnapshotText(await currentMarket(), lang, phnomPenhToday().day))
    return
  }
  if (/^\/(fuel|gas)(@\w+)?$/i.test(command)) {
    const fuel = (await currentMarket())?.fuel
    await sendText(chatId, fuel ? fuelLines(fuel, (k, p) => tr(lang, k, p), phnomPenhToday().day, lang).join("\n") : tr(lang, "fuel.none"))
    return
  }
  const now = Date.now()
  if (now - (groupNoticeAt.get(chatId) ?? 0) < 10 * 60_000) return
  groupNoticeAt.set(chatId, now)
  if (groupNoticeAt.size > 5_000) groupNoticeAt.delete(groupNoticeAt.keys().next().value!)
  const me = await tg<{ username?: string }>("getMe", {})
  await sendText(chatId, tr(lang, "bot.groupPrivate", { bot: me.result?.username ? `@${me.result.username}` : "@luychlat_bot" }))
}

async function isAdminChat(chatId: number) {
  const { data } = await botDb().rpc("bot_admin_chats", { p_key: botKey() })
  return ((data as { chat_id: number }[] | null) ?? []).some((r) => Number(r.chat_id) === chatId)
}

const usd = (n: number) => `$${n.toLocaleString("en-US")}`

const ddmmyyyy = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`

/** /setrate <KHR per USD> [<as-of date>] · /setrate clear — NBC's newer official rate when the automatic feed lags. */
/** /setfuel <regular> <super> <diesel> [<lpg>[kg|L]] [<from> <to>] — MoC prices for a 10-day cycle (admins). */
async function setFuelReply(text: string, chatId: number) {
  const today = phnomPenhToday().day
  const input = parseSetFuel(text, today)
  if (!input) {
    const fuel = (await currentMarket())?.fuel
    return [
      "⛽ /setfuel <សាំងធម្មតា> <សាំងស៊ុបពែរ> <ម៉ាស៊ូត> [<ហ្គាស>kg|L] [<ពីថ្ងៃ> <ដល់ថ្ងៃ>]",
      "ឧ. /setfuel 4150 4500 3950 3800kg  (វដ្ដ ១០ ថ្ងៃបច្ចុប្បន្ន)",
      "ឧ. /setfuel 4150 4500 3950 3800kg 11-10-2026 20-10-2026",
      ...(fuel ? ["", ...fuelLines(fuel, (k, p) => tr("km", k, p), today, "km")] : []),
    ].join("\n")
  }
  const saved = await setFuelPrices(input)
  if (!saved?.fuel) return "⚠️ មិនអាចរក្សាទុកបានទេ។ សូមសាកម្ដងទៀត។"
  const note = `${input.regular}/${input.super}/${input.diesel}${input.lpg ? `/${input.lpg}${input.lpg_unit}` : ""} · ${input.from}–${input.to}`
  logEvent("info", "setfuel", `Fuel prices set via Telegram: ${note}`)
  await botDb().rpc("bot_admin_audit", { p_key: botKey(), p_chat_id: chatId, p_action: "SET_FUEL_PRICES", p_note: note })
  return ["✅ បានកំណត់តម្លៃប្រេង៖", ...fuelLines(saved.fuel, (k, p) => tr("km", k, p), today, "km")].join("\n")
}

async function setRateReply(text: string, chatId: number) {
  const input = parseSetRate(text, phnomPenhToday().day)
  if (!input) {
    const nbc = (await currentMarket())?.nbc
    const now = nbc ? `\nឥឡូវ៖ $1 = ${nbc.usd_khr.toLocaleString("en-US")}៛ · As of ${ddmmyyyy(nbc.date)} (${nbc.source === "manual" ? "admin" : nbc.source === "nbc" ? "nbc.gov.kh" : nbc.source === "gdt" ? "tax.gov.kh" : "Frankfurter"})` : ""
    return `💵 /setrate <អត្រា> [<ថ្ងៃ As of>]\nឧ. /setrate 4057 05-10-2026 (ថ្ងៃលំនាំដើម = ថ្ងៃធ្វើការបន្ទាប់)\n/setrate clear — ត្រឡប់ទៅប្រភពស្វ័យប្រវត្តិ${now}`
  }
  const saved = await setManualRate(input)
  if (!saved) return "⚠️ មិនអាចរក្សាទុកបានទេ។ សូមសាកម្ដងទៀត។"
  logEvent("info", "setrate", input === "clear" ? "NBC rate back to the automatic source (Telegram /setrate clear)" : `NBC rate set via Telegram: $1 = ${input.usd_khr} KHR as of ${input.date}`)
  await botDb().rpc("bot_admin_audit", {
    p_key: botKey(),
    p_chat_id: chatId,
    p_action: input === "clear" ? "CLEAR_RATE_OVERRIDE" : "SET_RATE_OVERRIDE",
    p_note: input === "clear" ? null : `$1 = ${input.usd_khr} KHR · as of ${input.date}`,
  })
  if (input === "clear") return "✅ ត្រឡប់ទៅអត្រា NBC ស្វ័យប្រវត្តិ។"
  return `✅ បានកំណត់អត្រា NBC៖ $1 = ${input.usd_khr.toLocaleString("en-US")}៛ · As of ${ddmmyyyy(input.date)}\nប្រើរហូតដល់ប្រភពស្វ័យប្រវត្តិមានអត្រាថ្ងៃនោះ។`
}

/** /setgold <kilo sell> <kilo buy> [<jewelry sell> <jewelry buy>] · /setgold clear */
async function setGoldReply(text: string, chatId: number) {
  const input = parseSetGold(text)
  if (!input) {
    const local = (await currentMarket())?.local_gold
    const now = local ? `\nឥឡូវ (${local.date}, ${local.source === "manual" ? "admin" : "CSNJ"})៖ មាសគីឡូ ${usd(local.kilo.sell)} / ${usd(local.kilo.buy)}${local.jewelry ? ` · មាសគ្រឿង ${usd(local.jewelry.sell)} / ${usd(local.jewelry.buy)}` : ""}` : ""
    return `🪙 /setgold <គីឡូលក់> <គីឡូទិញ> [<គ្រឿងលក់> <គ្រឿងទិញ>]\nឧ. /setgold 5010 4960 5010 4935\n/setgold clear — ត្រឡប់ទៅតម្លៃ CSNJ ស្វ័យប្រវត្តិ${now}`
  }
  if (input !== "clear") {
    const reference = (await currentMarket())?.gold?.reference.GOLD_24K
    if (!plausible(input, reference)) return "⚠️ តម្លៃមិនសមហេតុផល (ទិញ ≤ លក់ ហើយជិតតម្លៃទីផ្សារ)។ សូមពិនិត្យលេខម្ដងទៀត។"
  }
  const saved = await setManualGold(input)
  if (!saved) return "⚠️ មិនអាចរក្សាទុកបានទេ។ សូមសាកម្ដងទៀត។"
  logEvent("info", "setgold", input === "clear" ? "Gold prices back to CSNJ (Telegram /setgold clear)" : `Gold prices set via Telegram: kilo ${input.kilo.sell}/${input.kilo.buy}${input.jewelry ? `, jewelry ${input.jewelry.sell}/${input.jewelry.buy}` : ""}`)
  // Admin audit log (as the admin linked to this chat).
  await botDb().rpc("bot_admin_audit", {
    p_key: botKey(),
    p_chat_id: chatId,
    p_action: input === "clear" ? "CLEAR_GOLD_OVERRIDE" : "SET_GOLD_OVERRIDE",
    p_note: input === "clear" ? null : `kilo ${input.kilo.sell}/${input.kilo.buy}${input.jewelry ? ` · jewelry ${input.jewelry.sell}/${input.jewelry.buy}` : ""}`,
  })
  if (input === "clear") return "✅ ត្រឡប់ទៅតម្លៃ CSNJ ស្វ័យប្រវត្តិ (Oknha News)។"
  const j = saved.local_gold?.jewelry
  return `✅ បានកំណត់តម្លៃមាសថ្ងៃនេះ៖\n• មាសគីឡូ: លក់ចេញ ${usd(input.kilo.sell)} | ទិញចូល ${usd(input.kilo.buy)}${j ? `\n• មាសគ្រឿង: លក់ចេញ ${usd(j.sell)} | ទិញចូល ${usd(j.buy)}` : ""}\nបង្ហាញក្នុងអេប លុយឆ្លាត និង bulletin ថ្ងៃនេះ។`
}

// Unsafe files per chat in the last 24 hours (this server's memory); from the 3rd on, the chat is ignored.
const unsafeFiles = new Map<number, number[]>()

/** A file sent to the bot. It is never downloaded or opened. */
async function handleDocument(chatId: number, doc: NonNullable<NonNullable<Update["message"]>["document"]>, languageCode?: string) {
  const ctx = await botContext(chatId)
  const lang: Locale = ctx?.linked ? contextLocale(ctx) : telegramLocale(languageCode)
  const reason = unsafeByName(doc.file_name ?? "", doc.mime_type)
  if (!reason) {
    await sendText(chatId, tr(lang, "bot.fileUseApp") + SIGNATURE)
    return
  }
  const now = Date.now()
  const recent = (unsafeFiles.get(chatId) ?? []).filter((t) => now - t < 86_400_000)
  recent.push(now)
  unsafeFiles.set(chatId, recent)
  if (unsafeFiles.size > 10_000) unsafeFiles.delete(unsafeFiles.keys().next().value!)
  if (recent.length > 3) return
  const ext = (doc.file_name ?? "").toLowerCase().match(/\.([a-z0-9]{1,8})$/)?.[1] ?? "?"
  logEvent("security", "upload-bot", `Unsafe file sent to the bot (${reason}, .${ext})${ctx?.linked ? "" : " · unlinked chat"}${recent.length === 3 ? " — chat ignored 24 h" : ""}`, { fold: true })
  await sendText(chatId, tr(lang, "recon.file.unsafe"))
}

/** Telegram's interface language → ours (Chinese variants → zh). */
/**
 * The bot's language before a chat picks one: Khmer, except Chinese for a
 * Chinese Telegram app. An English phone setting is common in Cambodia, so it
 * no longer means English — users switch with /lang (or /en).
 */
function telegramLocale(code: string | undefined): Locale {
  if (code?.startsWith("zh")) return "zh"
  return "km"
}

/** /lang without a choice: one button per language. */
const LANG_BUTTONS = {
  inline_keyboard: [
    [
      { text: "🇰🇭 ភាសាខ្មែរ", callback_data: "lang:km" },
      { text: "🇨🇳 中文", callback_data: "lang:zh" },
      { text: "🇬🇧 English", callback_data: "lang:en" },
    ],
  ],
}

function sameSecret(a: string | null, b: string | null) {
  if (!a || !b || a.length !== b.length) return false
  return timingSafeEqual(Buffer.from(a), Buffer.from(b))
}

/** A button of a feature still in testing, tapped by an account that can't use it yet. */
async function soon(callbackId: string, lang: Locale) {
  await tg("answerCallbackQuery", { callback_query_id: callbackId, text: tr(lang, "bot.featureSoon").slice(0, 190), show_alert: true })
}

/**
 * The members-only gate (founder, 20/10/2026 — lib/bot/gate.ts): in a private chat, true when the chat is NOT linked
 * to an «អេប លុយឆ្លាត» account — the polite note (or the button's alert) was sent and nothing else may run. The app's
 * deep links pass; a failed lookup sends nothing and does nothing. No bypass by Telegram id or role: an admin's
 * unlinked Telegram sees exactly what a stranger sees (founder, 20/10/2026). Never throws.
 */
async function gated(chat: { id: number; type: string } | undefined, opts: { text?: string | null; contact?: boolean; name?: string; callbackId?: string }): Promise<boolean> {
  if (!chat || chat.type !== "private") return false
  try {
    // A deep link from the app (or the reset contact): through without asking the database.
    if (isAppDeepLink(opts.text) || opts.contact) return false
    const ctx = await botContext(chat.id)
    const decision = gateDecision({ chatType: chat.type, text: opts.text, contact: opts.contact, linked: ctx ? ctx.linked : null })
    if (decision === "pass") return false
    if (decision === "quiet") {
      logEvent("warn", "bot-gate", "Bot context lookup failed — the message was not handled", { fold: true })
      return true
    }
    if (opts.callbackId) await tg("answerCallbackQuery", { callback_query_id: opts.callbackId, text: GATE_ALERT, show_alert: true })
    // /start: the welcome; anything else (a number typed by hand, «hello»): where to tap, short (founder, 2/11/2026).
    else if (wantsWelcome(opts.text)) await sendWelcome(chat.id, opts.name)
    else await sendText(chat.id, SIGNUP_NUDGE, { reply_markup: gateKeyboard() })
    return true
  } catch {
    return true // never a crash or an error text; nothing processed
  }
}

/** The polite members-only note with the free sign-up button — the one reply an unlinked private chat ever gets. */
function sendGate(chatId: number, name?: string) {
  return sendText(chatId, gateMessage(name), { reply_markup: gateKeyboard() })
}

/** /start in an unlinked chat: the welcome under the «where to tap» picture (founder, 3/11/2026); the plain note if the photo fails. */
async function sendWelcome(chatId: number, name?: string) {
  const png = await readFile(path.join(process.cwd(), SHARE_GUIDE)).catch(() => null)
  const sent = png && (await sendPosterPhoto(chatId, png, welcomeCaption(name), { reply_markup: gateKeyboard() }))
  if (!sent) await sendGate(chatId, name)
}

export async function POST(request: Request) {
  if (!sameSecret(request.headers.get("x-telegram-bot-api-secret-token"), webhookSecret())) {
    // Someone other than Telegram (or an old secret) calling the webhook.
    logEvent("security", "webhook", "Rejected webhook call: wrong or missing secret", { fold: true })
    return NextResponse.json({ ok: false }, { status: 401 })
  }
  let update: Update
  try {
    update = (await request.json()) as Update
  } catch {
    return NextResponse.json({ ok: true })
  }
  // Added to / removed from a group: start the 10-minute "link a pool" clock, or stop tracking it.
  const membership = update.my_chat_member
  if (membership) {
    if (membership.chat.type === "group" || membership.chat.type === "supergroup") {
      const status = membership.new_chat_member?.status ?? ""
      if (status === "member" || status === "administrator") await noteGroupJoined(membership.chat.id, telegramLocale(membership.from?.language_code))
      else if (status === "left" || status === "kicked") await noteGroupLeft(membership.chat.id)
    }
    return NextResponse.json({ ok: true })
  }
  // The channels' discussion groups (founder, 21/10/2026 — lib/server/channel-guard.ts): an edited message or a reaction
  // is read only there; every other group and chat ignores them.
  if (update.message_reaction) {
    await guardReaction(update.message_reaction)
    return NextResponse.json({ ok: true })
  }
  if (update.edited_message) {
    const e = update.edited_message
    if (e && (e.chat.type === "group" || e.chat.type === "supergroup")) await guardDiscussionMessage(e)
    return NextResponse.json({ ok: true })
  }
  if (update.callback_query) {
    // Members only in a private chat (groups — LCA Approval, pools — are never gated).
    const cb = update.callback_query
    if (await gated(cb.message?.chat, { callbackId: cb.id })) return NextResponse.json({ ok: true })
    if (isFirstStepsCallback(update.callback_query.data)) {
      // 🎙️ / 📸 / 💬 under the support team's first-steps message (founder, 3/12/2026 — lib/support-bot.ts).
      const ctx = update.callback_query.message ? await botContext(update.callback_query.message.chat.id) : null
      await (await import("@/lib/server/support-bot")).handleFirstStepsCallback(update.callback_query, contextLocale(ctx))
    } else if (isAtmReportCallback(update.callback_query.data)) {
      await handleAtmReportCallback(update.callback_query)
    } else if (isGiftCallback(update.callback_query.data)) {
      const ctx = update.callback_query.message ? await botContext(update.callback_query.message.chat.id) : null
      const chat = update.callback_query.message?.chat.id
      if (chat && !featureOk(await botFeatures(chat), "gifts")) await soon(update.callback_query.id, contextLocale(ctx))
      else await handleGiftCallback(update.callback_query, contextLocale(ctx))
    } else if (isHeldCallback(update.callback_query.data)) {
      const ctx = update.callback_query.message ? await botContext(update.callback_query.message.chat.id) : null
      await handleHeldCallback(update.callback_query, contextLocale(ctx))
    } else if (isHeldDismissCallback(update.callback_query.data)) {
      const ctx = update.callback_query.message ? await botContext(update.callback_query.message.chat.id) : null
      await handleHeldDismiss(update.callback_query, contextLocale(ctx))
    } else if (isBankUndo(update.callback_query.data)) {
      const ctx = update.callback_query.message ? await botContext(update.callback_query.message.chat.id) : null
      await handleBankUndoCallback(update.callback_query, contextLocale(ctx))
    } else if (isSlipCallback(update.callback_query.data)) {
      await handleSlipCallback(update.callback_query)
    } else if (isErpDrawCallback(update.callback_query.data)) {
      // The owner's draw from DL Staff: ✅ into the Personal wallet, ❌ not (Task #521).
      await handleErpDrawCallback(update.callback_query)
    } else if (isTipCallback(update.callback_query.data)) {
      await handleTipCallback(update.callback_query)
    } else if (isDebtLinkCallback(update.callback_query.data)) {
      await handleDebtLinkCallback(update.callback_query)
    } else if (isResetUnlockCallback(update.callback_query.data)) {
      // «✅ គឺខ្ញុំ — ផ្ញើកូដថ្មី» on a reset-lock alert (founder, 31/12/2026).
      await handleResetUnlockCallback(update.callback_query)
    } else if (isAccountCallback(update.callback_query.data)) {
      await handleAccountCallback(update.callback_query)
    } else if (isScheduledPostCallback(update.callback_query.data)) {
      await handleScheduledPostCallback(update.callback_query)
    } else if (isPlaceReviewCallback(update.callback_query.data)) {
      await handlePlaceReviewCallback(update.callback_query)
    } else if (isDuaCallback(update.callback_query.data)) {
      await handleDuaCallback(update.callback_query)
    } else if (isNasheedCallback(update.callback_query.data)) {
      await handleNasheedCallback(update.callback_query)
    } else if (isPosterCallback(update.callback_query.data)) {
      await handlePosterCallback(update.callback_query)
    } else if (isGroupSlipCallback(update.callback_query.data)) {
      await handleGroupSlipCallback(update.callback_query)
    } else if (isBillKhqrCallback(update.callback_query.data)) {
      await handleBillKhqrCallback(update.callback_query)
    } else if (isPoolFlowCallback(update.callback_query.data)) {
      await handlePoolFlowCallback(update.callback_query)
    } else if (isSalarySavingCallback(update.callback_query.data)) {
      // ✅ ផ្ទេរ / ពេលក្រោយ under «ប្រាក់ខែចូលហើយ» (founder, 4/11/2026).
      await handleSalarySavingCallback(update.callback_query, contextLocale(await botContext(update.callback_query.message?.chat.id ?? 0)))
    } else if (isDuplicateCallback(update.callback_query.data)) {
      // 🗑 / ✅ under «recorded twice?» (founder, 4/11/2026).
      await handleDuplicateCallback(update.callback_query, contextLocale(await botContext(update.callback_query.message?.chat.id ?? 0)))
    } else if (isKhqrDebtCallback(update.callback_query.data)) {
      // ✅ / ❌ «is this <customer>'s repayment?» under a KHQR sale (founder, 4/11/2026).
      await handleKhqrDebtCallback(update.callback_query)
    } else if (isInvoiceCallback(update.callback_query.data)) {
      const chat = update.callback_query.message?.chat.id
      if (chat && !featureOk(await botFeatures(chat), "invoices")) await soon(update.callback_query.id, "km")
      else await handleInvoiceCallback(update.callback_query)
    }
    else await handleCallback(update.callback_query)
    return NextResponse.json({ ok: true })
  }
  const message = update.message
  if (message && (message.chat.type === "group" || message.chat.type === "supergroup")) {
    // A channel's discussion group: moderated, nothing else (no pool, no approval handling there).
    if (await guardDiscussionMessage(message)) return NextResponse.json({ ok: true })
    // A super admin's reply /addapprover [login] or /removeapprover: a co-approver for «LCA Approval» (founder, 19/10/2026).
    if (message.text && isApproverCommand(message.text)) {
      await handleApproverCommand(message.chat.id, message.from?.id, message.text, message.reply_to_message?.from)
      return NextResponse.json({ ok: true })
    }
    // An approver's reply to a waiting post's card: its new caption, the card redrawn in place (founder, 20/10/2026).
    if (message.text && message.reply_to_message?.from?.is_bot) {
      // @username first (the founder's «បានកែសម្រួលដោយ @username»), else the name.
      const editor = message.from?.username ? `@${message.from.username}` : [message.from?.first_name, message.from?.last_name].filter(Boolean).join(" ").trim()
      if (await editCardByReply(message.chat.id, message.reply_to_message.message_id, message.from?.id, editor, message.text)) return NextResponse.json({ ok: true })
      // …or to the daily tip's card: an approver's new text, shown with ✅ / ❌ first (founder, 25/10/2026 — Task #503).
      if (await handleTipReply(message.chat.id, message.reply_to_message.message_id, message.text, { from: message.from?.id })) return NextResponse.json({ ok: true })
    }
    // A card pasted back without swiping to reply (founder, 21/10/2026): starting with «📢 គោលដៅផ្សាយ…», it edits the
    // latest waiting card here — the same approver check as a reply.
    if (message.text && !message.reply_to_message) {
      const editor = message.from?.username ? `@${message.from.username}` : [message.from?.first_name, message.from?.last_name].filter(Boolean).join(" ").trim()
      if (await editLatestCardByPaste(message.chat.id, message.from?.id, editor, message.text)) return NextResponse.json({ ok: true })
    }
    const fileId = bestPhoto(message.photo)
    await handleGroupMessage(message.chat.id, message.text ?? message.caption ?? "", telegramLocale(message.from?.language_code), message.from?.id, {
      fileId,
      replyTo: message.reply_to_message?.from?.is_bot ? message.reply_to_message.message_id : null,
      uniqueId: message.photo?.find((p) => p.file_id === fileId)?.file_unique_id ?? null,
      messageId: message.message_id,
      fromName: [message.from?.first_name, message.from?.last_name].filter(Boolean).join(" ") || message.from?.username || "",
    }, message.chat.title, message.chat.is_forum === true)
    return NextResponse.json({ ok: true })
  }
  if (!message || message.chat.type !== "private") return NextResponse.json({ ok: true })
  // Members only (founder, 20/10/2026): an unlinked chat gets the polite note and the sign-up button — no slip reading,
  // no logging, no commands. The app's deep links (/start <link code>, /start reset_…, the reset contact) pass.
  if (await gated(message.chat, { text: message.text, contact: Boolean(message.contact), name: message.from?.first_name })) return NextResponse.json({ ok: true })

  // A du'a recording from the super admin (/setdua, or an audio file then the du'a's button) — anything else goes on.
  const duaFile: DuaIncoming | null = message.audio
    ? { fileId: message.audio.file_id, kind: "audio", caption: message.caption, size: message.audio.file_size }
    : message.voice
      ? { fileId: message.voice.file_id, kind: "voice", caption: message.caption, size: message.voice.file_size }
      : message.document?.file_id && /^audio\//.test(message.document.mime_type ?? "")
        ? { fileId: message.document.file_id, kind: "document", caption: message.caption, size: message.document.file_size }
        : null
  if (duaFile && duaWantsAudio(message.chat.id, duaFile.kind)) {
    const chatId = message.chat.id
    const voice = message.voice
    after(async () => {
      if (await handleDuaAudio(chatId, duaFile)) return
      // Not a du'a after all (a voice note with nothing waiting): the usual voice logging.
      if (!voice) return
      const ctx = await botContext(chatId)
      if (!ctx?.linked) await sendGate(chatId, message.from?.first_name)
      else await handleVoiceMessage(chatId, voice, ctx)
    })
    return NextResponse.json({ ok: true })
  }
  if (message.voice) {
    const chatId = message.chat.id
    const voice = message.voice
    // A voice reply to a slip's "add a note" prompt becomes that note.
    const replyTo = message.chat.type === "private" ? message.reply_to_message?.message_id : undefined
    // Downloading and transcribing can take a while: answer Telegram now so it doesn't resend the update.
    after(async () => {
      const ctx = await botContext(chatId)
      if (!ctx?.linked) await sendGate(chatId, message.from?.first_name)
      else await handleVoiceMessage(chatId, voice, ctx, replyTo ? (text) => handleNoteReply(chatId, replyTo, text, true) : undefined)
    })
    return NextResponse.json({ ok: true })
  }
  // A photo: a bank slip to read (Gemini Vision) and save with one tap on a category.
  const slipPhoto = bestPhoto(message.photo)
  // An admin's MoC fuel notice (forwarded from @mocnewsfeed, or captioned «/setfuel»): read as the notice, not a slip
  // (founder, 21/10/2026 — lib/server/moc-fuel-sync.ts handleFuelNoticePhoto; never applied without the admin's /setfuel).
  // A super admin's «ព្រឹត្តិការណ៍ពិសេស» (founder, 2/12/2026): a photo captioned /special → a poster in «LCA Approval».
  if (slipPhoto && message.chat.type === "private" && isSpecialCommand(message.caption)) {
    const chatId = message.chat.id
    const fromId = message.from?.id
    const messageId = message.message_id ?? Date.now()
    after(async () => (await import("@/lib/server/special-event")).handleSpecialPhoto(chatId, fromId, slipPhoto, message.caption ?? "", messageId))
    return NextResponse.json({ ok: true })
  }
  if (slipPhoto && isFuelNoticePhoto({ caption: message.caption, forwardedFrom: message.forward_origin?.chat?.username ?? message.forward_from_chat?.username }) && (await isAdminChat(message.chat.id))) {
    const chatId = message.chat.id
    after(() => handleFuelNoticePhoto(chatId, slipPhoto, message.caption))
    return NextResponse.json({ ok: true })
  }
  if (slipPhoto) {
    const chatId = message.chat.id
    // Reading takes several seconds: answer Telegram now so it doesn't resend the update.
    after(async () => {
      const ctx = await botContext(chatId)
      if (!ctx?.linked) await sendGate(chatId, message.from?.first_name)
      // A home-charging caption ("សាកឡាននៅផ្ទះ 56.9kwh") isn't a bank slip: logged even where slips are still off.
      else if (photoRoute(message.caption) === "slip" && !featureOk(await botFeatures(chatId), "bank_slips")) await sendText(chatId, tr(contextLocale(ctx), "bot.featureSoon"))
      else await handlePrivatePhoto(chatId, slipPhoto, message.caption)
    })
    return NextResponse.json({ ok: true })
  }
  // Password reset: the person shared their own Telegram contact (Telegram has verified the number).
  if (message.contact) {
    const chatId = message.chat.id
    const lang = telegramLocale(message.from?.language_code)
    const own = message.contact.user_id !== undefined && message.contact.user_id === message.from?.id
    const done = { reply_markup: { remove_keyboard: true } }
    if (!own) {
      await sendText(chatId, tr(lang, "bot.resetNotOwnContact"), done)
      return NextResponse.json({ ok: true })
    }
    const { data } = await botDb().rpc("bot_reset_contact", { p_key: botKey(), p_chat_id: chatId, p_phone: message.contact.phone_number })
    const r = data as { status?: string; code?: string } | null
    // No password reset waiting in this chat: the bot's «share my number» — sign up, or sign in by a one-tap link
    // (founder, 30/10/2026 — lib/telegram-signup.ts).
    if (!r) {
      const from = message.from
      after(() => signUpByContact({ chatId, phone: message.contact!.phone_number, firstName: from?.first_name, lastName: from?.last_name, username: from?.username, language: lang }))
      return NextResponse.json({ ok: true })
    }
    if (r?.status === "ok" && r.code) await tg("sendMessage", { chat_id: chatId, text: tr(lang, "bot.resetCode", { code: r.code }), parse_mode: "HTML", ...done })
    else await sendText(chatId, tr(lang, r?.status === "mismatch" ? "bot.resetMismatch" : "bot.resetExpired"), done)
    return NextResponse.json({ ok: true })
  }
  // A location (the /atm button): the nearest ATMs and branches.
  if (message.location) {
    // A missing-ATM report waiting for its location; else the nearest ATMs.
    if (!(await handleReportLocation(message.chat.id, message.location.latitude, message.location.longitude))) await handleAtmLocation(message.chat.id, message.location)
    return NextResponse.json({ ok: true })
  }
  if (message.document) {
    await handleDocument(message.chat.id, message.document, message.from?.language_code)
    return NextResponse.json({ ok: true })
  }
  if (!message.text) return NextResponse.json({ ok: true })

  const chatId = message.chat.id
  // A missing-ATM report waiting for its short note.
  if (!menuCommand(message.text) && (await handleReportNote(chatId, message.text))) return NextResponse.json({ ok: true })
  // Replies: to a slip's "add a note" prompt → that note; a super admin's to a daily-tip preview → edits it.
  if (message.reply_to_message && message.chat.type === "private") {
    const replyTo = message.reply_to_message.message_id
    if (
      (await handleNoteReply(chatId, replyTo, message.text)) ||
      // The answer to «💬 សួរក្រុមជំនួយ» → a support ticket (founder, 3/12/2026).
      (await (await import("@/lib/server/support-bot")).handleSupportReply(chatId, replyTo, message.text, contextLocale(await botContext(chatId)))) ||
      (await handleTipReply(chatId, replyTo, message.text)) ||
      (await handleAccountGoalReply(chatId, replyTo, message.text))
    )
      return NextResponse.json({ ok: true })
  }
  // Right after ✏️ in «LCA Approval»: the approver's next text here is the daily tip's new text (Task #503).
  if (!message.reply_to_message && !menuCommand(message.text) && (await handleTipEditText(chatId, message.text))) return NextResponse.json({ ok: true })
  // Before linking, replies follow the Telegram app's language (Khmer by default);
  // linked chats use the language chosen in the app or with /lang.
  const lang: Locale = telegramLocale(message.from?.language_code)
  // A tap on the 1-tap keyboard runs the same handler as its slash command.
  const text = menuCommand(message.text) ?? message.text
  const [command, payload] = text.trim().split(/\s+/, 2)
  const key = botKey()!
  const db = botDb()

  // /start reset_<token>: the deep link from "forgot password" in the app.
  if (command === "/start" && payload && /^reset_[0-9a-f]{32}$/.test(payload)) {
    const { data } = await db.rpc("bot_reset_bind", { p_key: key, p_token: payload.slice(6), p_chat_id: chatId })
    if (data === "phone") {
      // Only the person's own number proves the account: Telegram shares it with this button.
      await sendText(chatId, tr(lang, "bot.resetShareContact"), {
        reply_markup: { keyboard: [[{ text: tr(lang, "bot.resetShareButton"), request_contact: true }]], resize_keyboard: true, one_time_keyboard: true },
      })
    } else await sendText(chatId, tr(lang, data === "other" ? "bot.resetUseEmail" : "bot.resetExpired"))
    return NextResponse.json({ ok: true })
  }
  if (command === "/start" && payload && /^[0-9a-fA-F]{32}$/.test(payload)) {
    const { data, error } = await db.rpc("bot_link_chat", {
      p_key: key,
      p_code: payload,
      p_chat_id: chatId,
      p_username: message.from?.username ?? null,
      p_language: telegramLocale(message.from?.language_code),
    })
    const result = data as { ok: boolean; name?: string } | null
    if (error) logEvent("error", "bot", `Telegram link failed: ${error.message}`, { fold: true })
    if (error || !result?.ok) await sendText(chatId, tr(lang, "bot.linkFailed") + SIGNATURE)
    else await sendText(chatId, tr(lang, "bot.linked", { name: result.name || "" }) + SIGNATURE, KEYBOARD_OFF)
  } else if (/^\/setgold(@\w+)?$/i.test(command) && (await isAdminChat(chatId))) {
    // Admins only: today's Phnom Penh gold counter prices (others get the normal help).
    await sendText(chatId, await setGoldReply(text, chatId))
  } else if (/^\/poster(@\w+)?$/i.test(command) && (await isAdminChat(chatId))) {
    // Admins only: preview a festival poster here (/poster pchumben); nothing is posted publicly.
    const problem = await sendFestivalPoster(chatId, payload)
    if (problem) await sendText(chatId, problem)
  } else if (/^\/islamicpreview(@\w+)?$/i.test(command) && (await isAdminChat(chatId))) {
    // Admins only: today's @LuyChlatIslamic previews now (✅ / 🚀 / ❌ as always; nothing is posted without a tap).
    const { previewIslamicNow } = await import("@/lib/server/scheduled-posts")
    const done = await previewIslamicNow()
    await sendText(chatId, done.length ? ["🌙 Preview Channel ឥស្លាម៖", ...done].join("\n") : "🌙 គ្មានការផ្សាយ Channel ឥស្លាមដែលនៅសល់សម្រាប់ថ្ងៃនេះទេ។")
  } else if (/^\/fuelsync(@\w+)?$/i.test(command) && (await isAdminChat(chatId))) {
    // Admins only: check the MoC channel now (a late notice), instead of waiting for the next slot.
    await sendText(chatId, "⛽ កំពុងពិនិត្យ t.me/mocnewsfeed …")
    const { checkMocFuel } = await import("@/lib/server/moc-fuel-sync")
    const result = await checkMocFuel(phnomPenhToday().day, false)
    const fuel = (await currentMarket())?.fuel
    await sendText(chatId, [`⛽ /fuelsync៖ ${result}`, ...(fuel ? ["", ...fuelLines(fuel, (k, p) => tr("km", k, p), phnomPenhToday().day, "km")] : [])].join("\n"))
  } else if (/^\/special(@\w+)?$/i.test(command) && (await isAdminChat(chatId))) {
    // «ព្រឹត្តិការណ៍ពិសេស» without a photo: how to send one (the photo with the caption — handled above).
    await sendText(chatId, SPECIAL_HELP)
  } else if (/^\/setfuel(@\w+)?$/i.test(command) && (await isAdminChat(chatId))) {
    // Admins only: MoC fuel and gas prices for a 10-day cycle (others get the normal help).
    await sendText(chatId, await setFuelReply(text, chatId))
  } else if (/^\/market(@\w+)?$/i.test(command)) {
    // The whole market snapshot (NBC, gold, fuel): for every chat, linked or not.
    const ctx = await botContext(chatId)
    await sendText(chatId, marketSnapshotText(await currentMarket(), ctx?.linked ? contextLocale(ctx) : lang, phnomPenhToday().day))
  } else if (/^\/(fuel|gas)(@\w+)?$/i.test(command)) {
    // Fuel and gas prices: for every chat, linked or not.
    const ctx = await botContext(chatId)
    const replyLang = ctx?.linked ? contextLocale(ctx) : lang
    const fuel = (await currentMarket())?.fuel
    await sendText(chatId, fuel ? fuelLines(fuel, (k, p) => tr(replyLang, k, p), phnomPenhToday().day, replyLang).join("\n") : tr(replyLang, "fuel.none"))
  } else if (/^\/setrate(@\w+)?$/i.test(command) && (await isAdminChat(chatId))) {
    // Admins only: NBC's newer official USD rate (others get the normal help).
    await sendText(chatId, await setRateReply(text, chatId))
  } else if (/^\/(lang|language|km|en|zh)(@\w+)?$/i.test(command)) {
    // /lang km | en | zh, or the shortcuts /km /en /zh — the bot's language for this chat; /lang alone shows buttons.
    const short = command.slice(1).split("@")[0].toLowerCase()
    const choice = short === "km" || short === "en" || short === "zh" ? short : payload?.toLowerCase()
    if (choice === "km" || choice === "en" || choice === "zh") {
      const { data } = await db.rpc("bot_set_language", { p_key: key, p_chat_id: chatId, p_language: choice })
      await (data ? sendText(chatId, tr(choice, "bot.langSet"), KEYBOARD_OFF) : sendGate(chatId, message.from?.first_name))
    } else {
      const ctx = await botContext(chatId)
      await sendText(chatId, tr(ctx?.linked ? contextLocale(ctx) : lang, "bot.langPick"), { reply_markup: LANG_BUTTONS })
    }
  } else if (/^\/menu(@\w+)?$/i.test(command)) {
    // The 1-tap buttons on request: compact, with "❌ បិទ Menu" to close them.
    const ctx = await botContext(chatId)
    const locale = ctx?.linked ? contextLocale(ctx) : lang
    await sendText(chatId, tr(locale, "bot.menuOpen"), await menuFor(chatId, locale))
  } else if (command === "/menuclose") {
    const ctx = await botContext(chatId)
    await sendText(chatId, tr(ctx?.linked ? contextLocale(ctx) : lang, "bot.menuClosed"), KEYBOARD_OFF)
  } else if (/^\/bills?(@\w+)?$/i.test(command) || /^វិក្កយបត្រ$/.test(text.trim())) {
    // /bills: the workspace's bills and deposit maturities.
    const ctx = await botContext(chatId)
    if (!ctx?.linked) await sendGate(chatId, message.from?.first_name)
    else await sendBillsOverview(chatId)
  } else if (/^\/report(@\w+)?$/i.test(command)) {
    // The nightly report on demand (founder, 19/10/2026): super admins' private chat only.
    const { data: supers } = await db.rpc("bot_super_admin_chats", { p_key: key })
    if (!((supers as { chat_id: number }[] | null) ?? []).some((c) => Number(c.chat_id) === chatId)) await sendText(chatId, "🔒 សម្រាប់ Super Admin ប៉ុណ្ណោះ។")
    else {
      const { sendNightlyReport } = await import("@/lib/server/nightly-report")
      const { phnomPenhToday } = await import("@/lib/server/market-sync")
      const sent = await sendNightlyReport(phnomPenhToday().day)
      await sendText(chatId, sent ? `✅ បានផ្ញើរបាយការណ៍ទៅ ${sent} កន្លែង។` : "⚠️ ផ្ញើរបាយការណ៍មិនបានទេ។")
    }
  } else if (isSetDuaCommand(command)) {
    // The super admin sets a du'a's recording (founder, 19/10/2026): the nine du'as, then the audio.
    await handleSetDua(chatId, payload)
  } else if (/^\/voice(@\w+)?$/i.test(command)) {
    // «🔔 សំឡេង Voice Telegram»: each KHQR sale also as a spoken Khmer voice note (/voice on | off, or toggle).
    const want = /^(on|បើក)$/i.test(payload ?? "") ? true : /^(off|បិទ)$/i.test(payload ?? "") ? false : null
    const { data } = await db.rpc("bot_set_voice_alerts", { p_key: key, p_chat_id: chatId, p_on: want })
    const r = data as { status: string; on?: boolean } | null
    const { paymentVoiceNote } = await import("@/lib/server/voice-alert")
    const ready = Boolean(await paymentVoiceNote(1000, "KHR"))
    if (r?.status !== "ok") await sendGate(chatId, message.from?.first_name)
    else await sendText(
      chatId,
        [
            r.on ? "🔔 សំឡេង Voice Telegram៖ បើក — ការលក់តាម KHQR នីមួយៗ នឹងផ្ញើជាសារសំឡេង «ទទួលបានប្រាក់ …» ផងដែរ។" : "🔕 សំឡេង Voice Telegram៖ បិទ — នៅតែទទួលសារជាអក្សរដដែល។",
            ...(r.on && !ready ? ["", "ℹ️ សំឡេងខ្មែរមិនទាន់ដំឡើងនៅឡើយ — សារសំឡេងនឹងចាប់ផ្ដើមភ្លាមៗពេលដំឡើងរួច។"] : []),
            "",
            `👉 /voice ${r.on ? "off" : "on"}`,
          ].join("\n"),
    )
  } else if (/^\/adhan(@\w+)?$/i.test(command)) {
    // The Adhan as audio at each prayer (founder, 20/10/2026): /adhan on | off, or toggle. Turning it on turns the
    // prayer alerts on too; they go out only while Islamic Mode is on in the app.
    const want = /^(on|បើក)$/i.test(payload ?? "") ? true : /^(off|បិទ)$/i.test(payload ?? "") ? false : null
    const { data } = await db.rpc("bot_set_adhan_audio", { p_key: key, p_chat_id: chatId, p_on: want })
    const r = data as { status: string; on?: boolean } | null
    if (r?.status !== "ok") await sendGate(chatId, message.from?.first_name)
    else await sendText(
      chatId,
        [
            r.on
              ? "🕌 អាហ្សានជាសំឡេង៖ បើក — ដល់ម៉ោងសឡាតនីមួយៗ បូតនឹងផ្ញើសំឡេងអាហ្សាន ជាមួយម៉ោង និងទីតាំង។"
              : "🔕 អាហ្សានជាសំឡេង៖ បិទ — នៅតែទទួលការរំលឹកម៉ោងសឡាតជាអក្សរដដែល។",
            ...(r.on ? ["", "ℹ️ ទូរស័ព្ទរោទ៍តាមសំឡេងជូនដំណឹងរបស់ Telegram — ចុចលើសារ ដើម្បីស្ដាប់អាហ្សាន។ ត្រូវបើកមុខងារឥស្លាមក្នុងអេប។"] : []),
            "",
            `👉 /adhan ${r.on ? "off" : "on"}`,
          ].join("\n"),
    )
  } else if (/^\/atm(@\w+)?$/i.test(command)) {
    // The nearest ATMs and branches: a location button, or a province / town name. Public data.
    await handleAtmCommand(chatId, text.trim().replace(/^\S+\s*/, ""))
  } else if (/^\/(car|ev)(@\w+)?$/i.test(command)) {
    const ctx = await botContext(chatId)
    if (!ctx?.linked) await sendGate(chatId, message.from?.first_name)
    else await sendCarReport(chatId, contextLocale(ctx))
  } else if (/^\/nssf(@\w+)?$/i.test(command)) {
    // NSSF basics, and the account's own cards with copy buttons.
    const ctx = await botContext(chatId)
    await sendNssfInfo(chatId, ctx?.linked ? contextLocale(ctx) : lang)
  } else if (/^\/(digest|weekly)(@\w+)?$/i.test(command)) {
    // This week's digest now — only for chats that switched the digest on (it shows money totals).
    await sendDigestNow(chatId, lang)
  } else if (/^\/(cfo|healthcheck)(@\w+)?$/i.test(command)) {
    // 🩺 The business owner's weekly health brief, now (private chat, numbers on).
    await sendCfoNow(chatId)
  } else if (/^\/(rate|gold)(@\w+)?$/i.test(command)) {
    // Calculators: members only (founder, 20/10/2026 — the gate above; checked again here).
    const ctx = await botContext(chatId)
    const answer = ctx?.linked ? await marketAnswer(text, contextLocale(ctx)) : null
    if (!ctx?.linked) await sendGate(chatId, message.from?.first_name)
    else if (answer) await sendText(chatId, answer)
  } else if (/^\/(ai|ask)(@\w+)?$/i.test(command)) {
    // LuyChlat AI: "/ai <question>", or /ai alone (and the 🤖 button) to be asked for one. Answered after the reply to Telegram.
    const ctx = await botContext(chatId)
    if (!ctx?.linked) await sendGate(chatId, message.from?.first_name)
    else {
      const question = text.trim().replace(/^\S+\s*/, "").slice(0, 1000)
      after(() => handleAiQuestion(chatId, question, contextLocale(ctx)))
    }
  } else if (/^\/(guide|manual)(@\w+)?$/i.test(command)) {
    // The user guide, as a button that opens it.
    const ctx = await botContext(chatId)
    const replyLang = ctx?.linked ? contextLocale(ctx) : lang
    const url = await appUrl()
    await sendText(chatId, tr(replyLang, "bot.guideIntro"), url ? { reply_markup: { inline_keyboard: [[{ text: tr(replyLang, "bot.guideButton"), url: `${url}/guide` }]] } } : {})
  } else if (/^\/gift(@\w+)?$/i.test(command)) {
    // /gift <name>: the two-way gift history (linked chats; the database checks plan and opt-in).
    const ctx = await botContext(chatId)
    if (!ctx?.linked) await sendGate(chatId, message.from?.first_name)
    else if (!featureOk(await botFeatures(chatId), "gifts")) await sendText(chatId, tr(contextLocale(ctx), "bot.featureSoon"))
    else await handleGiftLookup(chatId, text.trim().replace(/^\S+\s*/, ""), contextLocale(ctx))
  } else if (/^\/(pool|fund|trip|spend)(@\w+)?$/i.test(command)) {
    // Shared pools live in the group the keeper linked (never balances in a private chat).
    await sendText(chatId, tr(lang, "pool.bot.private"))
  } else if (isInvoiceRequest(text)) {
    // /invoice, "គិតលុយ 12$ …": a receipt photo with KHQR to forward (FREE: 5 a month) — while in testing, staff and test accounts only.
    if (!featureOk(await botFeatures(chatId), "invoices")) await sendText(chatId, tr(lang, "bot.featureSoon"))
    else await handleInvoiceMessage(chatId, text.trim().slice(0, 500), lang)
  } else if (command === "/stop") {
    const { data } = await db.rpc("bot_unlink_chat", { p_key: key, p_chat_id: chatId })
    await (data ? sendText(chatId, tr(lang, "bot.unlinked") + SIGNATURE) : sendGate(chatId, message.from?.first_name))
  } else {
    // Linked chats: /help shows the logging examples, other text is an entry to confirm.
    const ctx = await botContext(chatId)
    if (!ctx?.linked) await sendGate(chatId, message.from?.first_name)
    else if (asksForBalance(command)) await handleEntryMessage(chatId, command, ctx) // /balance → the in-app pointer
    else if (command.startsWith("/")) {
      const locale = contextLocale(ctx)
      const extras = [transcriptionProvider() && tr(locale, "bot.cmdHelpVoice"), isRouting(ctx) && tr(locale, "bot.cmdHelpRoute")].filter(Boolean)
      // /start, /help and unknown commands: the examples (the ≡ menu has the commands; /menu shows buttons).
      await sendText(chatId, [tr(locale, "bot.cmdHelp"), ...extras].join("\n\n") + (await guideLine(locale)), KEYBOARD_OFF)
    }
    else {
      const plain = message.text.trim()
      const locale = contextLocale(ctx)
      // Gifts in testing: for everyone else a gift-like message is simply an entry to log.
      const giftText = isGiftMessage(plain) && featureOk(await botFeatures(chatId), "gifts")
      // An EAC electricity notice forwarded from the EAC bot: a new bill, or the bill paid.
      const eac = parseEacNotice(plain)
      // A bank alert forwarded (or pasted) to the bot: saved at once, with ↩️ Undo.
      const alert = eac ? null : parseBankAlert(plain)
      // Calculators first ("how much is 100$ in riel?" has an exact answer), then questions for LuyChlat AI
      // (PRO: free accounts keep the privacy pointer for balance questions), then an entry to log.
      const calc = alert ? null : await marketAnswer(plain, locale)
      const toAi =
        !eac &&
        !alert &&
        !giftText &&
        !calc &&
        (isAiQuestion(plain) || asksWhoOwesMe(plain) || (ctx.pro && asksForBalance(plain)) || (await awaitingAiQuestion(chatId)))
      if (eac) await handleEacNotice(chatId, eac, ctx)
      else if (alert) await handleBankAlert(chatId, alert, plain, locale)
      else if (giftText) await handleGiftMessage(chatId, plain, locale)
      else if (calc) await sendText(chatId, calc)
      else if (toAi) after(() => handleAiQuestion(chatId, plain.slice(0, 1000), locale))
      else await handleEntryMessage(chatId, plain.slice(0, 300), ctx)
    }
  }
  return NextResponse.json({ ok: true })
}
