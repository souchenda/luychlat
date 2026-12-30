import { createHash } from "crypto"
import { NextResponse } from "next/server"

import { parseMerchantPayment } from "@/lib/bot/merchant-khqr"
import { withDbRetry } from "@/lib/db-retry"
import { logEvent } from "@/lib/server/events"
import { notifyOwner, ownerText, transferText, type TransferResult } from "@/lib/server/biz-group-bot"
import { askHeldKhqr, type Held } from "@/lib/server/held-bot"
import { offerDebtMatch } from "@/lib/server/khqr-debt-bot"
import { announcePoolPayment } from "@/lib/server/pool-flow"
import { botDb, botKey } from "@/lib/server/telegram-bot"
import { isLatePush, shouldEmit, soundboxPush } from "@/lib/soundbox"
import { khqrQuiet } from "@/lib/khqr-quiet"
import { sendSoundboxPush } from "@/lib/server/web-push"
import { sendPaymentVoice } from "@/lib/server/voice-alert"

/**
 * KHQR ingest API — a merchant's own tool (e.g. AUTOBOK) pushes each bank
 * payment notification it reads, and LuyChlat records it as Sales income in
 * the business workspace the key belongs to (the bank's wallet in that
 * currency), once per bank reference.
 *
 *   POST /api/khqr/ingest
 *   Authorization: Bearer lck_<64 hex>        (Settings › Telegram › Business KHQR group)
 *   Content-Type: application/json
 *
 * Body — either the bank's message as is:
 *   { "text": "Received 1.00 USD from Sreyleak Tim,ABA Bank by KHQR,on 06-Oct-2026 10:22PM, at … (Hash. a1a576d9)." }
 * or the fields:
 *   { "bank": "ACLEDA" | "ABA", "amount": 1.00, "currency": "USD" | "KHR", "ref": "a1a576d9",
 *     "payer": "Sreyleak Tim", "paid_at": "2026-10-06T22:22:00+07:00" }
 * (aliases: hash / transactionId → ref, sender → payer, timestamp → paid_at — ISO 8601 with
 * its offset: "2026-10-06T22:22:00+07:00" or the true UTC "2026-10-06T15:22:00Z"). Other
 * fields (e.g. chatId) are ignored: the key decides the business. Optional:
 * "notify_group": true posts "✅ +$1.00 បានកត់ត្រា …" in the Telegram group(s) linked to the business.
 *
 * Answers: 201 recorded · 202 held (no wallet of the receiving bank — the owner is asked which wallet) ·
 * 200 duplicate (already recorded — safe to retry) · 401 bad key ·
 * 402 plan required · 403 not allowed · 422 not a payment / no wallet · 429 too many.
 */
export const runtime = "nodejs"

// lck_… a business's key (Sales income); lcp_… a shared pool's key (asks its group which share paid).
const KEY = /^lc[kp]_[a-f0-9]{64}$/
const hits = new Map<string, number[]>()
const PER_MINUTE = 120

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : typeof v === "number" ? String(v) : "")

export async function POST(request: Request) {
  const auth = request.headers.get("authorization") ?? ""
  const apiKey = auth.replace(/^Bearer\s+/i, "").trim()
  if (!KEY.test(apiKey)) return NextResponse.json({ ok: false, status: "unauthorized", error: "Missing or malformed API key (Authorization: Bearer lck_…)" }, { status: 401 })
  const keyHash = createHash("sha256").update(apiKey).digest("hex")

  const now = Date.now()
  const recent = (hits.get(keyHash) ?? []).filter((t) => now - t < 60_000)
  if (recent.length >= PER_MINUTE) return NextResponse.json({ ok: false, status: "rate_limited" }, { status: 429 })
  hits.set(keyHash, [...recent, now])
  if (hits.size > 2_000) hits.delete(hits.keys().next().value!)

  let body: Record<string, unknown>
  try {
    const raw = await request.text()
    if (raw.length > 8_000) return NextResponse.json({ ok: false, status: "invalid", error: "Body too large" }, { status: 413 })
    body = JSON.parse(raw) as Record<string, unknown>
    if (!body || typeof body !== "object") throw new Error("not an object")
  } catch {
    return NextResponse.json({ ok: false, status: "invalid", error: "Body must be JSON" }, { status: 400 })
  }

  // The bank's message as is, or the fields.
  const text = str(body.text, 2_000)
  const parsed = text ? parseMerchantPayment(text) : null
  if (text && !parsed) return NextResponse.json({ ok: false, status: "invalid", error: "Not an ACLEDA / ABA PayWay KHQR payment message" }, { status: 422 })
  const pay = parsed
    ? {
        bank: parsed.bank,
        amount: parsed.amount,
        currency: parsed.currency,
        ref: parsed.ref,
        payer: parsed.payer,
        posted_at: parsed.postedAt,
        payer_account: parsed.payerAccount,
        merchant: parsed.merchant,
      }
    : {
        bank: str(body.bank, 10).toUpperCase(),
        amount: typeof body.amount === "number" ? body.amount : Number(str(body.amount, 30).replace(/,/g, "")),
        currency: str(body.currency, 5).toUpperCase(),
        ref: str(body.ref ?? body.hash ?? body.transactionId ?? body.transaction_id, 64),
        payer: str(body.payer ?? body.sender, 80) || null,
        posted_at: str(body.paid_at ?? body.timestamp, 40) || null,
        // Optional: the payer's account ending and the receiver ("at SOU CHENDA") — an own transfer is recorded as one.
        payer_account: str(body.payer_account, 30) || null,
        merchant: str(body.merchant ?? body.receiver, 80) || null,
        // The account that received it («***-**7387»): the owner's business with a wallet on that account gets it,
        // in that wallet — one key for all the owner's shops (founder, 8/11/2026).
        receiving_account: str(body.receiving_account, 40) || null,
      }

  if (apiKey.startsWith("lcp_")) {
    // A shared pool: the payment waits for the treasurer to tap which share it is (in the pool's group).
    // Idempotent by reference: a try cancelled by a lock wait wrote nothing and is safe to repeat (lib/db-retry.ts).
    const { data: opened, error: poolError } = await withDbRetry(() => botDb().rpc("bot_pool_khqr_ingest", { p_key: botKey(), p_key_hash: keyHash, p_pay: { ...pay, ref: pay.ref || null } }))
    if (poolError) {
      logEvent("error", "pool", `Pool KHQR ingest failed: ${poolError.message}`, { fold: true })
      return NextResponse.json({ ok: false, status: "error" }, { status: 500 })
    }
    const o = opened as { status: string; id?: string; chat_id?: number | null }
    if (o.status === "ok") await announcePoolPayment(o).catch(() => null)
    const code: Record<string, number> = { ok: 201, duplicate: 200, unauthorized: 401, no_pool: 410, invalid: 422 }
    return NextResponse.json({ ok: o.status === "ok" || o.status === "duplicate", status: o.status, pending_id: o.id ?? null }, { status: code[o.status] ?? 500 })
  }

  // A sale is never lost to a lock wait (24/12 and 26/12/2026: cancelled by the 3 s statement timeout while DL Staff's
  // ERP sync recorded the same sale): retried — safe, khqr_record answers «duplicate» for a reference already in.
  const { data, error, attempts } = await withDbRetry(() => botDb().rpc("bot_khqr_ingest", { p_key: botKey(), p_key_hash: keyHash, p_pay: pay }))
  if (!error && attempts > 1) logEvent("warn", "khqr", `KHQR ingest recorded after ${attempts} tries (a lock wait)`, { fold: true })
  if (error) {
    logEvent("error", "khqr", `KHQR ingest failed after ${attempts} tries: ${error.message}`, { fold: true })
    return NextResponse.json({ ok: false, status: "error" }, { status: 500 })
  }
  const r = data as {
    status: string
    transaction_id?: string
    workspace_id?: string
    workspace?: string
    wallet?: string
    amount?: number
    currency?: "USD" | "KHR"
    bank?: string
    posted_at?: string
    from_wallet?: string
    from_bank?: string | null
    suffix?: string
    /** «Record only» (workspaces.khqr_quiet): the business's own device announces payments — App Luy Chlat stays silent. */
    quiet?: boolean
  }
  const quiet = khqrQuiet(r)
  // No wallet of the receiving bank: held (202) and the owner is asked which wallet — never booked into
  // Cash or another bank's wallet. A retry of the same payment is not asked twice.
  if (r.status === "ask") {
    logEvent("info", "khqr", `KHQR ${r.bank} payment held — no wallet of that bank (${r.workspace})`, { fold: true })
    const asked = r.workspace_id ? await askHeldKhqr({ workspaceId: r.workspace_id }, r as Held) : false
    return NextResponse.json(
      { ok: true, status: "held", asked, workspace: r.workspace ?? null, amount: r.amount ?? null, currency: r.currency ?? null, bank: r.bank ?? null, ref: pay.ref ? String(pay.ref).toLowerCase() : null },
      { status: 202 },
    )
  }
  const http: Record<string, number> = { ok: 201, transfer: 201, duplicate: 200, unauthorized: 401, plan_required: 402, not_writable: 403, invalid: 422, no_wallet: 422 }
  const status = http[r.status] ?? 500
  const message =
    r.status === "ok" && r.amount !== undefined && r.currency
      ? await ownerText(r, pay.payer)
      : r.status === "transfer" && r.amount !== undefined && r.currency
        ? transferText(r as TransferResult)
        : null

  if (r.status === "ok" || r.status === "transfer") {
    logEvent("info", "khqr", `KHQR ${r.bank} ${r.status === "transfer" ? "own transfer" : "payment"} pushed by API (${r.workspace})`, { fold: true })
    // The bank groups stay clean: the business owner is told privately (their chat with the bot) — unless the
    // business is «record only» (founder, 8/11/2026: one announcer, never two).
    if (quiet) logEvent("info", "khqr", `KHQR ${r.bank} recorded quietly (record only) — ${r.workspace}`, { fold: true })
    else if (message && r.workspace_id) await notifyOwner({ workspaceId: r.workspace_id }, message)
    // A customer who owes (AR) paying: the owner is asked «is this <customer>'s repayment?» — never booked without ✅
    // (founder, 4/11/2026). Not awaited: the SoundBox never waits for it, and a failure never touches the sale.
    if (!quiet && r.status === "ok" && r.transaction_id) void offerDebtMatch(r.transaction_id).catch((e) => logEvent("warn", "khqr", `Debt match failed: ${(e as Error).message}`, { fold: true }))
  }
  // SoundBox (/soundbox): a customer's payment only — never an own-account transfer. The database
  // checks again (INCOME, bank reference, Sales) and members get it live through Supabase Realtime.
  if (!quiet && shouldEmit(r.status) && r.transaction_id) {
    const { error: soundError } = await botDb().rpc("bot_soundbox_emit", {
      p_key: botKey(),
      p_transaction_id: r.transaction_id,
      p_payer: pay.payer ?? null,
      // The customer's bank as the message prints it ("ABA Bank"), or the API's payer_bank.
      p_payer_bank: parsed?.via ?? (str(body.payer_bank, 60) || null),
    })
    if (soundError) logEvent("warn", "soundbox", `SoundBox event not emitted: ${soundError.message}`, { fold: true })
    // A late push (the bank's time over 10 minutes before now — AUTOBOK catching up): listed on the SoundBox
    // screen only. No voice note, no push, no «not announced» alert — an hours-old ring looks like a new sale.
    const late = isLatePush(r.posted_at, Date.now())
    if (late) logEvent("info", "soundbox", `Late KHQR push (${r.posted_at}) listed, not rung`, { fold: true })
    else if (r.workspace_id && r.amount !== undefined && r.currency) {
      // «🔔 សំឡេង Voice Telegram» (pocket mode): the sale spoken as a voice note, for owners who turned it on.
      await sendPaymentVoice(r.workspace_id, r.amount, r.currency).catch(() => 0)
      // The screen may be off or the browser asleep: the phones of the business's people get a push too.
      await sendSoundboxPush(r.workspace_id, soundboxPush({ id: r.transaction_id, amount: r.amount, currency: r.currency, payer: pay.payer ?? null, account_name: r.workspace ?? null })).catch(() => 0)
    }
  }

  return NextResponse.json(
    {
      ok: r.status === "ok" || r.status === "duplicate",
      status: r.status === "ok" ? "recorded" : r.status,
      transaction_id: r.transaction_id ?? null,
      workspace: r.workspace ?? null,
      wallet: r.wallet ?? null,
      amount: r.amount ?? null,
      currency: r.currency ?? null,
      bank: r.bank ?? pay.bank ?? null,
      ref: pay.ref ? String(pay.ref).toLowerCase() : null,
      posted_at: r.posted_at ?? null,
      message,
    },
    { status },
  )
}
