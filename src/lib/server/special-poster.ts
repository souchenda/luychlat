// Server only: the «ព្រឹត្តិការណ៍ពិសេស» poster (founder, 2/12/2026 — lib/special-event.ts), 1080 × 1350 (4:5, the Page's
// and Telegram's tallest feed image): the date pill centred on top, the title (gold) and subtitle centred, the founder's
// photo in a rounded gold frame (cover-cropped), and the logo — the mascot tile with «អេប លុយឆ្លាត» / «App Luy Chlat» —
// centred at the bottom in place of the footer (founder, 2/12/2026: «remove the footer, put the logo instead»; the logo
// once, so no logo in the header either).
// The photo is whatever the founder sent — the poster adds every word, so a photo never needs text of its own.
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

import { createCanvas, loadImage } from "@napi-rs/canvas"

import { latinCanvas } from "@/lib/numerals"

import { FAMILIES, drawSpread, loadFonts, posterAssetsReady, posterMascot, roundRect, wrap } from "./poster-kit"
import { botToken, tg } from "./telegram-bot"

export const SPECIAL_W = 1080
export const SPECIAL_H = 1350

const KM_MONTHS = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"]

/** The date line under the subtitle: «ថ្ងៃទី 2 ខែធ្នូ ឆ្នាំ 2026» (0-9 — Task #440). */
export function specialDateLine(day: string): string {
  const [yy, mm, dd] = day.split("-").map(Number)
  return `ថ្ងៃទី ${dd} ខែ${KM_MONTHS[mm - 1]} ឆ្នាំ ${yy}`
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

/**
 * The Khmer frame (founder, 2/12/2026 — «should it have a Khmer frame?»): the founder's own kbach backdrop, 1080 × 1350 —
 * deep emerald, the kbach / lotus watermark and four golden ornate corners (public/images/holidays, README.txt). Missing,
 * the brand emerald is used; the app never draws ornaments as clipart.
 */
const KBACH_BACKDROP = path.join(process.cwd(), "public", "images", "holidays", "bg_royal_coronation.jpg")
/** Inside the frame, clear of the corner ornaments: the text and the photo stay between x 160 and 920. */
const INNER = { x: 160, w: 760 }

export async function specialPoster(o: { photo: Buffer; kicker?: string | null; title: string; subtitle: string | null; day: string }): Promise<Buffer> {
  loadFonts()
  await posterAssetsReady
  const image = await loadImage(o.photo)
  const W = SPECIAL_W
  const H = SPECIAL_H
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
  if (existsSync(KBACH_BACKDROP)) ctx.drawImage(await loadImage(readFileSync(KBACH_BACKDROP)), 0, 0, W, H)

  // The founder's pattern (2/12/2026 — «the date doesn't go on top»): the title (gold) at the top, a short gold rule, the
  // subtitle (white), then the date (gold) right above the photo — all centred.
  ctx.textAlign = "center"
  ctx.textBaseline = "alphabetic"
  const width = INNER.w
  // Up to 96 px on one line; a title that needs two lines at most 80 px.
  let size = 96
  ctx.font = `700 ${size}px ${FAMILIES}`
  let titleLines = titleRows(ctx, o.title, width)
  while (size > 48 && (titleLines.some((l) => ctx.measureText(l).width > width) || (titleLines.length > 1 && size > 80))) {
    size -= 4
    ctx.font = `700 ${size}px ${FAMILIES}`
    titleLines = titleRows(ctx, o.title, width)
  }
  // The kicker (founder, 2/12/2026 — «no word of congratulation at all»): a gold-edged label with a small gold diamond
  // each side, «✦ អបអរសាទរ ការចុះបញ្ជី ✦», above the title.
  let top = 128
  if (o.kicker) {
    ctx.font = `600 34px ${FAMILIES}`
    const kw = ctx.measureText(o.kicker).width
    const kh = 60
    const pw = kw + 120
    const kx = (W - pw) / 2
    const ky = 112
    roundRect(ctx, kx, ky, pw, kh, kh / 2)
    ctx.fillStyle = "rgba(6,78,59,0.72)"
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = "rgba(252,211,77,0.85)"
    ctx.stroke()
    const diamond = (cx: number) => {
      ctx.beginPath()
      ctx.moveTo(cx, ky + kh / 2 - 9)
      ctx.lineTo(cx + 7, ky + kh / 2)
      ctx.lineTo(cx, ky + kh / 2 + 9)
      ctx.lineTo(cx - 7, ky + kh / 2)
      ctx.closePath()
      ctx.fillStyle = "#fcd34d"
      ctx.fill()
    }
    diamond(kx + 32)
    diamond(kx + pw - 32)
    ctx.fillStyle = "#fde68a"
    ctx.fillText(o.kicker, W / 2, ky + 42)
    top = ky + kh + 24
  }
  let y = top + size
  ctx.font = `700 ${size}px ${FAMILIES}`
  ctx.fillStyle = "#fde68a"
  for (const line of titleLines) {
    ctx.fillText(line, W / 2, y)
    y += Math.round(size * 1.38)
  }
  // The gold rule between the title and what follows.
  y -= Math.round(size * 1.38) - Math.round(size * 0.62)
  ctx.fillStyle = "rgba(252,211,77,0.85)"
  roundRect(ctx, W / 2 - 50, y, 100, 4, 2)
  ctx.fill()
  y += 4 + 58
  if (o.subtitle) {
    ctx.font = `500 36px ${FAMILIES}`
    ctx.fillStyle = "rgba(255,255,255,0.94)"
    for (const line of wrap(ctx, o.subtitle, width, 2)) {
      ctx.fillText(line, W / 2, y)
      y += 56
    }
  }
  ctx.font = `600 34px ${FAMILIES}`
  ctx.fillStyle = "#fcd34d"
  ctx.fillText(specialDateLine(o.day), W / 2, y)
  y += 58

  // The photo: the rest of the space above the logo, cover-cropped (centred), in a rounded gold frame inside the kbach one.
  const logoTop = H - 196
  const box = { x: INNER.x, y: y - 6, w: INNER.w, h: logoTop - 28 - (y - 6) }
  const scale = Math.max(box.w / image.width, box.h / image.height)
  const sw = box.w / scale
  const sh = box.h / scale
  ctx.save()
  roundRect(ctx, box.x, box.y, box.w, box.h, 22)
  ctx.clip()
  ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, box.x, box.y, box.w, box.h)
  ctx.restore()
  roundRect(ctx, box.x, box.y, box.w, box.h, 22)
  ctx.lineWidth = 3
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
