// Server only: the «ព្រឹត្តិការណ៍ពិសេស» poster (founder, 2/12/2026 — lib/special-event.ts), 1080 × 1350 (4:5, the Page's
// and Telegram's tallest feed image): the date pill centred on top, the title (gold) and subtitle centred, the founder's
// photo in a rounded gold frame (cover-cropped), and the logo — the mascot tile with «អេប លុយឆ្លាត» / «App Luy Chlat» —
// centred at the bottom in place of the footer (founder, 2/12/2026: «remove the footer, put the logo instead»; the logo
// once, so no logo in the header either).
// The photo is whatever the founder sent — the poster adds every word, so a photo never needs text of its own.
import { createCanvas, loadImage } from "@napi-rs/canvas"

import { longDate } from "@/lib/dates"
import { latinCanvas } from "@/lib/numerals"

import { FAMILIES, FRAME, drawIcon, drawSpread, loadFonts, posterAssetsReady, posterMascot, roundRect, wrap } from "./poster-kit"
import { botToken, tg } from "./telegram-bot"

export const SPECIAL_W = 1080
export const SPECIAL_H = 1350

/** The date pill: «ថ្ងៃពុធ 2 ធ្នូ 2026» (0-9 — Task #440). */
function datePill(day: string): string {
  const [yy, mm, dd] = day.split("-").map(Number)
  return longDate(new Date(yy, mm - 1, dd, 12), "km").replace("ខែ", "").replace("ឆ្នាំ", "").replace(/ទី\s*0?(\d)/, "$1").replace(/\s+/g, " ").trim()
}

/**
 * The title on one line, else two split at one of the founder's own spaces — the most even split that fits («ពិធីអាពាហ៍ពិពាហ៍ខ្មែរ
 * / ចូលបញ្ជី UNESCO», never «… ចូល / បញ្ជី …» mid-word); the word wrapper only when no space gives a fitting split.
 */
export function titleRows(ctx: { measureText(t: string): { width: number } }, title: string, width: number): string[] {
  if (ctx.measureText(title).width <= width) return [title]
  const words = title.split(/\s+/).filter(Boolean)
  let best: [string, string] | null = null
  let bestW = Infinity
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" ")
    const b = words.slice(i).join(" ")
    const w = Math.max(ctx.measureText(a).width, ctx.measureText(b).width)
    if (w <= width && w < bestW) {
      best = [a, b]
      bestW = w
    }
  }
  return best ?? wrap(ctx as Parameters<typeof wrap>[0], title, width, 2)
}

export async function specialPoster(o: { photo: Buffer; title: string; subtitle: string | null; day: string }): Promise<Buffer> {
  loadFonts()
  await posterAssetsReady
  const image = await loadImage(o.photo)
  const W = SPECIAL_W
  const H = SPECIAL_H
  const { PAD } = FRAME
  const canvas = createCanvas(W, H)
  const ctx = latinCanvas(canvas.getContext("2d"))

  // The tip poster's emerald, glow and warmth (brand v3).
  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H)
  bg.addColorStop(0, "#064e3b")
  bg.addColorStop(0.6, "#047857")
  bg.addColorStop(1, "#059669")
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W * 0.9, H * 0.04, 0, W * 0.9, H * 0.04, W * 0.8)
  glow.addColorStop(0, "rgba(167,243,208,0.28)")
  glow.addColorStop(1, "rgba(167,243,208,0)")
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  const warm = ctx.createRadialGradient(0, H, 0, 0, H, W * 0.8)
  warm.addColorStop(0, "rgba(252,211,77,0.16)")
  warm.addColorStop(1, "rgba(252,211,77,0)")
  ctx.fillStyle = warm
  ctx.fillRect(0, 0, W, H)

  // The date pill, centred (the poster-kit pill's look: soft gold, a drawn calendar).
  ctx.font = `600 28px ${FAMILIES}`
  const pillText = datePill(o.day)
  const pillH = 56
  const pillW = ctx.measureText(pillText).width + 84
  const px = (W - pillW) / 2
  const py = 56
  roundRect(ctx, px, py, pillW, pillH, pillH / 2)
  ctx.fillStyle = "rgba(251,191,36,0.13)"
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = "rgba(251,191,36,0.6)"
  ctx.stroke()
  drawIcon(ctx, "calendar", px + 32, py + pillH / 2)
  ctx.fillStyle = "#fde68a"
  ctx.textAlign = "left"
  ctx.textBaseline = "alphabetic"
  ctx.fillText(pillText, px + 58, py + 38)

  // The title (gold, up to two balanced lines) and the subtitle (white, up to two), centred.
  ctx.textAlign = "center"
  ctx.textBaseline = "alphabetic"
  const width = W - 2 * PAD
  let size = 66
  ctx.font = `700 ${size}px ${FAMILIES}`
  let titleLines = titleRows(ctx, o.title, width)
  while (size > 48 && titleLines.some((l) => ctx.measureText(l).width > width)) {
    size -= 4
    ctx.font = `700 ${size}px ${FAMILIES}`
    titleLines = titleRows(ctx, o.title, width)
  }
  let y = 112 + 104
  ctx.fillStyle = "#fde68a"
  for (const line of titleLines) {
    ctx.fillText(line, W / 2, y)
    y += Math.round(size * 1.38)
  }
  if (o.subtitle) {
    ctx.font = `500 34px ${FAMILIES}`
    ctx.fillStyle = "rgba(255,255,255,0.92)"
    y += 2
    for (const line of wrap(ctx, o.subtitle, width, 2)) {
      ctx.fillText(line, W / 2, y)
      y += 54
    }
  }

  // The photo: the rest of the space above the footer, cover-cropped (centred), in a rounded gold frame.
  const logoTop = H - 128
  const box = { x: PAD, y: y - 6, w: width, h: logoTop - 36 - (y - 6) }
  const scale = Math.max(box.w / image.width, box.h / image.height)
  const sw = box.w / scale
  const sh = box.h / scale
  ctx.save()
  roundRect(ctx, box.x, box.y, box.w, box.h, 30)
  ctx.clip()
  ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, box.x, box.y, box.w, box.h)
  ctx.restore()
  roundRect(ctx, box.x, box.y, box.w, box.h, 30)
  ctx.lineWidth = 4
  ctx.strokeStyle = "rgba(252,211,77,0.85)"
  ctx.stroke()

  // The logo, centred: the mascot tile, «អេប លុយឆ្លាត» over «App Luy Chlat» (spread to the same width).
  const mark = 76
  ctx.font = `700 38px ${FAMILIES}`
  const name = "អេប លុយឆ្លាត"
  const nameW = ctx.measureText(name).width
  const lx = (W - (mark + 20 + nameW)) / 2
  const ly = logoTop + 16
  const logo = posterMascot()
  if (logo) {
    ctx.save()
    roundRect(ctx, lx, ly, mark, mark, 20)
    ctx.clip()
    ctx.drawImage(logo, lx, ly, mark, mark)
    ctx.restore()
  }
  roundRect(ctx, lx, ly, mark, mark, 20)
  ctx.lineWidth = 2
  ctx.strokeStyle = "rgba(252,211,77,0.75)"
  ctx.stroke()
  ctx.textAlign = "left"
  ctx.fillStyle = "#ffffff"
  ctx.fillText(name, lx + mark + 20, ly + 40)
  ctx.font = `500 22px ${FAMILIES}`
  ctx.fillStyle = "rgba(209,250,229,0.8)"
  drawSpread(ctx, "App Luy Chlat", lx + mark + 20, ly + 70, nameW)
  return canvas.toBuffer("image/png")
}

/** The photo the founder sent, by its Telegram file id (kept for the cards' redraws; a few at most). */
const photos = new Map<string, Buffer>()
export async function telegramPhoto(fileId: string): Promise<Buffer | null> {
  const hit = photos.get(fileId)
  if (hit) return hit
  const token = botToken()
  const file = await tg<{ file_path?: string }>("getFile", { file_id: fileId }).catch(() => null)
  if (!token || !file?.ok || !file.result?.file_path) return null
  const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.result.file_path}`).catch(() => null)
  if (!res?.ok) return null
  const buf = Buffer.from(await res.arrayBuffer())
  if (photos.size >= 6) photos.delete(photos.keys().next().value!)
  photos.set(fileId, buf)
  return buf
}
