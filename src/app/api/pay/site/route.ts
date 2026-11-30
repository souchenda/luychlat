import { NextResponse } from "next/server"

import { dataUrl, publicPayOf } from "@/lib/public-pay"
import { logEvent } from "@/lib/server/events"
import { clientIp, rateLimit } from "@/lib/server/guard"
import { botDb, botKey } from "@/lib/server/telegram-bot"
import { supabaseUrl } from "@/lib/supabase/config"

/**
 * luychlat.com/pay (founder, 30/11/2026 — Website/pay.js): the KHQR for PRO / ULTRA, only once the super admin ticked
 * «បង្ហាញលើ luychlat.com/pay» in Admin › Payment details; otherwise {show:false} and the page explains paying in the app.
 * The image comes as a data: URL (the website allows no outside image). Only luychlat.com may call it; cached 5 minutes,
 * so a new QR in Admin is on the page within minutes, with no website release.
 */
export const runtime = "nodejs"

const SITE = "https://luychlat.com"
const TTL_MS = 5 * 60_000
let cache: { at: number; body: Record<string, unknown> } | null = null

function cors(request: Request): Record<string, string> | null {
  const origin = request.headers.get("origin")
  if (origin !== null && origin !== SITE) return null
  return { "Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Methods": "GET", "Access-Control-Max-Age": "86400", Vary: "Origin" }
}

export function OPTIONS(request: Request) {
  const h = cors(request)
  return h ? new NextResponse(null, { status: 204, headers: h }) : new NextResponse(null, { status: 403 })
}

async function load(): Promise<Record<string, unknown>> {
  const { data, error } = await botDb().rpc("bot_public_pay", { p_key: botKey() })
  if (error) throw new Error(error.message)
  const pay = publicPayOf(data, supabaseUrl)
  if (!pay) return { show: false }
  const res = await fetch(pay.url, { signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`QR image HTTP ${res.status}`)
  const qr = dataUrl(res.headers.get("content-type"), new Uint8Array(await res.arrayBuffer()))
  if (!qr) throw new Error("QR image not png / jpeg / webp, or over 2 MB")
  return { show: true, qr, name: pay.name, bank: pay.bank }
}

export async function GET(request: Request) {
  const h = cors(request)
  if (!h) return NextResponse.json({ error: "forbidden_origin" }, { status: 403 })
  if (!rateLimit(`pay-site:${clientIp(request)}`, 30, 60_000).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: h })
  try {
    if (!cache || Date.now() - cache.at > TTL_MS) cache = { at: Date.now(), body: await load() }
    return NextResponse.json(cache.body, { headers: { ...h, "Cache-Control": "no-store" } })
  } catch (e) {
    logEvent("error", "public-pay", `luychlat.com/pay: QR not loaded — ${(e as Error).message}`, { fold: true })
    // The page keeps its «pay in the app» steps: never a broken image.
    return NextResponse.json({ show: false }, { headers: { ...h, "Cache-Control": "no-store" } })
  }
}
