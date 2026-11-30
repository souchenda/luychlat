/**
 * luychlat.com/pay (founder, 30/11/2026): what the public page may show of the payment details — the KHQR image, the
 * account name and the bank, only once the super admin ticked «បង្ហាញលើ luychlat.com/pay». Never the account number.
 * The image must be the one uploaded in Admin (our Supabase «payment-qr» bucket); the website's security policy allows no
 * outside image, so the API hands it over as a data: URL (`dataUrl`). Pure: the route is app/api/pay/site/route.ts.
 */

export type PublicPay = { url: string; name: string; bank: string }

export const QR_TYPES = ["image/png", "image/jpeg", "image/webp"] as const
export const MAX_QR_BYTES = 2 * 1024 * 1024

/** The row from public.bot_public_pay, checked: null unless it is a QR from our own bucket. */
export function publicPayOf(row: unknown, supabaseUrl: string): PublicPay | null {
  if (!row || typeof row !== "object") return null
  const r = row as Record<string, unknown>
  const url = typeof r.url === "string" ? r.url.trim() : ""
  let origin = ""
  try {
    origin = new URL(supabaseUrl).origin
  } catch {
    return null
  }
  if (!url.startsWith(`${origin}/storage/v1/object/public/payment-qr/`) || /[\s"<>]/.test(url) || url.length > 500) return null
  const text = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 80) : "")
  return { url, name: text(r.name), bank: text(r.bank) }
}

/** The image as the page shows it, or null (not an image we accept, or too big). */
export function dataUrl(contentType: string | null, bytes: Uint8Array): string | null {
  const type = (contentType ?? "").split(";")[0].trim().toLowerCase()
  if (!(QR_TYPES as readonly string[]).includes(type) || bytes.length === 0 || bytes.length > MAX_QR_BYTES) return null
  return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`
}
