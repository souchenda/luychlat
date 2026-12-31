// Server only: a national day or royal ceremony as a poster (founder, 20/10/2026) on the standard frame (poster-kit.ts):
// deep emerald and gold, the brand header and footer; centred — the title, the royal name or occasion, the dates as a
// gold chip, then the blessing. With the founder's official portrait: 1080 × 1350, the arched gold frame (no crest) and
// the founder's photographic royal backdrop when it is there (docs/BRAND_DESIGN_SYSTEM.md, chapter 2); without one, text only. A merit day
// (Visak Bochea) carries the gold lotus; a memorial day is drawn quieter, in softer gold.
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

import { createCanvas, loadImage, type Image, type SKRSContext2D } from "@napi-rs/canvas"

import { nationalDateLine, royalNumerals, type NationalDay } from "@/lib/calendar/cambodia-holidays"
import { latinCanvas } from "@/lib/numerals"

import { lotus } from "./festival-poster"
import { FAMILIES, FRAME, ISLAMIC_COMMUNITY_LINE, drawFooter, drawHeader, drawSpread, loadFonts, posterMascot, roundRect, wrap } from "./poster-kit"

// The official images (public/images/holidays, README.txt): only the files really there; none is ever invented.
const ASSET_FILES = {
  crest: "royal_crest_gold.png",
  backdrop: "bg_royal_coronation.jpg",
  monument: "bg_independence_monument.png",
  king_sihamoni: "portrait_king_sihamoni.png",
  king_father_sihanouk: "portrait_king_father_sihanouk.png",
  queen_mother: "portrait_queen_mother.png",
  // The Independence Day layout (founder, 6/11/2026 — «big national days never go out as text»): the monument photo, cut
  // out of its sky, and the national flag (public domain), both real files — never drawn.
  monumentPhoto: "photo_independence_monument.png",
  flag: "flag_cambodia.png",
  // The founder's Water Festival artwork (founder, 23/11/2026): the racing boat under the full moon, emerald and gold,
  // no text — the poster writes the greeting on its empty sky.
  waterFestival: "bg_water_festival.jpg",
  // The founder's «អកអំបុក សំពះព្រះខែ» artwork (founder, 23/11/2026): a family under the full moon — grandmother
  // feeding a grandchild ambok, parents and daughter praying to the moon, the offering tray; no text.
  okAmbok: "bg_ok_ambok.jpg",
  // The founder's New Year artwork (founder, 31/12/2026 — made with ChatGPT at his request, no text but the year):
  // gold fireworks and the 2027 numerals on emerald, calm bands top and bottom for the greeting and the brand.
  newYear: "bg_new_year.jpg",
} as const
type AssetName = keyof typeof ASSET_FILES
const assets: Partial<Record<AssetName, Image>> = {}
const ASSET_DIR = path.join(process.cwd(), "public", "images", "holidays")

/** Decoded once at start-up (canvas decodes only asynchronously); a missing or broken file is simply left out. */
export const nationalAssetsReady: Promise<void> = Promise.all(
  (Object.entries(ASSET_FILES) as [AssetName, string][]).map(async ([name, file]) => {
    const p = path.join(ASSET_DIR, file)
    if (!existsSync(p)) return
    try {
      assets[name] = await loadImage(readFileSync(p))
    } catch {
      // Left out: the poster keeps its text design.
    }
  }),
).then(() => undefined)

/**
 * A credit a portrait's licence asks for, added to the caption (README.txt). The official royal portraits the founder
 * provides need none (founder, 20/10/2026 — never a photo from the web for a royal poster).
 */
export const PORTRAIT_CREDITS: Partial<Record<string, string>> = {}

/** The monument photo's licence (CC BY-SA 4.0) asks for its author on every post that shows it. */
export const MONUMENT_CREDIT = "📷 រូបថតវិមានឯករាជ្យ៖ PsamatheM · CC BY-SA 4.0 · Wikimedia Commons"

/** «📷 រូបថត៖ …» for a day whose portrait is shown, else null. */
export function portraitCredit(d: NationalDay): string | null {
  if (monumentLayout(d)) return MONUMENT_CREDIT
  const key = d.assets?.portrait
  return key && assets[key] && PORTRAIT_CREDITS[key] ? `📷 រូបថត៖ ${PORTRAIT_CREDITS[key]}` : null
}

/** The monument-and-flag layout: a day that asks for the flag, once both photos are on the server. */
export const monumentLayout = (d: NationalDay) => Boolean(d.assets?.flag && assets.monumentPhoto && assets.flag)

/** Which official images a day shows now. */
export function nationalAssetsFor(d: NationalDay): { portrait: Image | null; crest: Image | null; monument: Image | null; backdrop: Image | null } {
  return {
    portrait: d.assets?.portrait ? (assets[d.assets.portrait] ?? null) : null,
    crest: d.assets?.crest ? (assets.crest ?? null) : null,
    monument: d.assets?.monument ? (assets.monument ?? null) : null,
    backdrop: d.assets?.backdrop ? (assets.backdrop ?? null) : null,
  }
}

const { W, H, PAD } = FRAME

/** Every line the poster draws (tested: no parentheses, nothing cut). */
export function nationalPosterLines(d: NationalDay, day: string) {
  return { pill: d.pill, title: d.posterTitle ?? d.title, subtitle: d.subtitle ?? null, date: nationalDateLine(d, day), message: d.posterMessage ?? d.message }
}

/**
 * The royal and national commemorations keep the traditional Khmer numerals, per palace protocol (founder, 21/10/2026 —
 * Task #440, the single exception); every other day of the engine (Islamic, Chinese, international …) draws 0-9.
 */
const numerals = (d: NationalDay, ctx: SKRSContext2D) => (royalNumerals(d) ? ctx : latinCanvas(ctx))

export function nationalDayPoster(d: NationalDay, day: string): { png: Buffer; truncated: boolean } {
  loadFonts()
  const art = nationalAssetsFor(d)
  if (monumentLayout(d)) return monumentPoster(d, day)
  if (art.portrait) return portraitPoster(d, day, art)
  if (d.motif === "water-festival") return waterFestivalPoster(d)
  if (d.motif === "new-year" && assets.newYear && day.startsWith("2027")) return newYearArtworkPoster(d, day, assets.newYear)
  if (d.motif === "ok-ambok" && assets.okAmbok) return artworkPoster(d, assets.okAmbok, OK_AMBOK_LINES, { kicker: 178, title: 254, rule: 282, rites: 330, cx: 440 }) // the sky left of the moon, clear of every face (founder, 23/11)
  const canvas = createCanvas(W, H)
  const ctx = numerals(d, canvas.getContext("2d"))
  const memorial = d.kind === "memorial"
  const text = nationalPosterLines(d, day)
  let truncated = false

  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H)
  bg.addColorStop(0, memorial ? "#052e26" : "#064e3b")
  bg.addColorStop(0.6, memorial ? "#064e3b" : "#047857")
  bg.addColorStop(1, memorial ? "#065f46" : "#059669")
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W / 2, FRAME.contentTop + 80, 0, W / 2, FRAME.contentTop + 80, W * 0.55)
  glow.addColorStop(0, memorial ? "rgba(253,230,138,0.12)" : "rgba(253,230,138,0.24)")
  glow.addColorStop(1, "rgba(253,230,138,0)")
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  drawHeader(ctx, { text: text.pill, icon: d.kind === "merit" ? (cx, cy) => lotus(ctx, cx, cy + 10, 0.34) : "calendar" })

  const width = W - 2 * PAD
  const gold = memorial ? "#fde68a" : "#fcd34d"
  ctx.textAlign = "center"
  ctx.textBaseline = "alphabetic"
  let y = FRAME.contentTop + 70
  if (d.kind === "merit") {
    lotus(ctx, W / 2, y + 20, 1.8)
    y += 90
  }

  // The title (gold, large), up to three lines — the founder's own lines when given, each kept whole (Task #457).
  let titleSize = 60
  ctx.font = `700 ${titleSize}px ${FAMILIES}`
  if (d.posterTitle)
    while (titleSize > 40 && d.posterTitle.split("\n").some((l) => ctx.measureText(l).width > width)) ctx.font = `700 ${--titleSize}px ${FAMILIES}`
  const titleLines = wrap(ctx, text.title, width, 3)
  if (titleLines.at(-1)?.endsWith("…")) truncated = true
  ctx.fillStyle = gold
  for (const line of titleLines) {
    ctx.fillText(line, W / 2, y)
    y += 80
  }

  // The royal name or the occasion (white), up to four lines.
  if (text.subtitle) {
    ctx.font = `600 36px ${FAMILIES}`
    ctx.fillStyle = "#ffffff"
    const subLines = wrap(ctx, text.subtitle, width - 40, 4)
    if (subLines.at(-1)?.endsWith("…")) truncated = true
    for (const line of subLines) {
      ctx.fillText(line, W / 2, y)
      y += 52
    }
    y += 8
  }

  // The dates as a gold chip.
  ctx.font = `600 30px ${FAMILIES}`
  const chipW = Math.min(width, ctx.measureText(text.date).width + 56)
  roundRect(ctx, (W - chipW) / 2, y - 6, chipW, 56, 28)
  ctx.fillStyle = "rgba(251,191,36,0.14)"
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = "rgba(251,191,36,0.6)"
  ctx.stroke()
  ctx.fillStyle = "#fde68a"
  ctx.fillText(text.date, W / 2, y + 32)
  y += 56 + 50

  // New Year (founder, 31/12/2026 — «មិនទាន់យកជាការបានទេ»: the text-only card left the middle empty): the app's own
  // fireworks over the new year in large gold numerals, emerald and gold only (pillar 1 — drawn by the app).
  if (d.motif === "new-year") {
    const artH = 360
    newYearArt(ctx, y - 30, artH, day.slice(0, 4))
    y += artH - 10
  }

  // The blessing (white), centred in the room left above the footer.
  const bottom = FRAME.footerTop - 30
  ctx.font = `500 36px ${FAMILIES}`
  let lines = wrap(ctx, text.message, width - 20, 6)
  while (lines.length * 56 > bottom - y && lines.length > 2) lines = wrap(ctx, text.message, width - 20, lines.length - 1)
  if (lines.at(-1)?.endsWith("…")) truncated = true
  let by = y + Math.max(0, (bottom - y - lines.length * 56) / 2) + 36
  ctx.fillStyle = "#ecfdf5"
  for (const line of lines) {
    ctx.fillText(line, W / 2, by)
    by += 56
  }
  if (by - 56 > bottom + 10) truncated = true

  drawFooter(ctx, d.kind === "islamic" ? { community: ISLAMIC_COMMUNITY_LINE } : {})
  return { png: canvas.toBuffer("image/png"), truncated }
}

/**
 * The Water Festival poster (founder, 23/11/2026 — «a text-only Water Festival is not acceptable»; modelled on his own
 * pages' painted posters): a warm paper sky with the greeting — «អបអរសាទរ», «ព្រះរាជពិធីបុណ្យអុំទូក», the three rites —
 * then the riverside: trees, the national flag on its poles (the real flag file), lamp posts, families cheering behind
 * the white balustrade, and a racing boat «ទូកង» of rowers in red with krama headbands on the turquoise river, floating
 * lanterns in front; the dark-green brand band below. Everything but the flag is drawn by the app (no web photo, no
 * architecture); the caption carries the full blessing.
 */
export const WATER_FESTIVAL_LINES = { kicker: "អបអរសាទរ", title: "ព្រះរាជពិធីបុណ្យអុំទូក", rites: "បណ្តែតប្រទីប · សំពះព្រះខែ · អកអំបុក", pill: "២៣–២៥ វិច្ឆិកា" } as const

/**
 * Fireworks and the new year (founder, 31/12/2026): gold and pale-emerald bursts of fading sparks behind the year in
 * large gold numerals with a soft glow; deterministic (seeded) so the poster's content hash stays put.
 */
function newYearArt(ctx: SKRSContext2D, top: number, h: number, year: string) {
  const rnd = seeded(1012027)
  const burst = (cx: number, cy: number, r: number, color: string, rays: number) => {
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.1)
    halo.addColorStop(0, color.replace("ALPHA", "0.22"))
    halo.addColorStop(1, color.replace("ALPHA", "0"))
    ctx.fillStyle = halo
    ctx.fillRect(cx - r * 1.2, cy - r * 1.2, r * 2.4, r * 2.4)
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + (rnd() - 0.5) * 0.12
      const len = r * (0.62 + rnd() * 0.38)
      const x0 = cx + Math.cos(a) * r * 0.18
      const y0 = cy + Math.sin(a) * r * 0.18
      const x1 = cx + Math.cos(a) * len
      const y1 = cy + Math.sin(a) * len + len * 0.06 // sparks fall a little
      const streak = ctx.createLinearGradient(x0, y0, x1, y1)
      streak.addColorStop(0, color.replace("ALPHA", "0"))
      streak.addColorStop(0.7, color.replace("ALPHA", "0.55"))
      streak.addColorStop(1, color.replace("ALPHA", "1"))
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - len * 0.02, x1, y1)
      ctx.lineWidth = 2.4
      ctx.lineCap = "round"
      ctx.strokeStyle = streak
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x1, y1, 2.6 + rnd() * 1.6, 0, Math.PI * 2)
      ctx.fillStyle = "rgba(255,251,235,0.9)"
      ctx.fill()
    }
    ctx.beginPath()
    ctx.arc(cx, cy, 4, 0, Math.PI * 2)
    ctx.fillStyle = "rgba(255,251,235,0.95)"
    ctx.fill()
  }
  const GOLD = "rgba(252,211,77,ALPHA)"
  const PALE = "rgba(209,250,229,ALPHA)"
  const AMBER = "rgba(251,191,36,ALPHA)"
  burst(W * 0.16, top + h * 0.3, 120, GOLD, 26)
  burst(W * 0.84, top + h * 0.26, 132, PALE, 28)
  burst(W * 0.3, top + h * 0.78, 78, AMBER, 20)
  burst(W * 0.71, top + h * 0.8, 88, GOLD, 22)
  // drifting sparkles
  for (let i = 0; i < 70; i++) {
    const x = PAD + rnd() * (W - 2 * PAD)
    const yy = top + rnd() * h
    ctx.beginPath()
    ctx.arc(x, yy, 0.8 + rnd() * 1.8, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(253,230,138,${(0.25 + rnd() * 0.5).toFixed(2)})`
    ctx.fill()
  }
  // the year
  const cy = top + h * 0.55
  ctx.save()
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.font = `800 250px ${FAMILIES}`
  const g = ctx.createLinearGradient(0, cy - 110, 0, cy + 110)
  g.addColorStop(0, "#fef3c7")
  g.addColorStop(0.45, "#fcd34d")
  g.addColorStop(1, "#d97706")
  ctx.shadowColor = "rgba(252,211,77,0.55)"
  ctx.shadowBlur = 40
  ctx.fillStyle = g
  ctx.fillText(year, W / 2, cy)
  ctx.shadowBlur = 0
  ctx.lineWidth = 2
  ctx.strokeStyle = "rgba(254,243,199,0.6)"
  ctx.strokeText(year, W / 2, cy)
  ctx.restore()
}

/** A deterministic pseudo-random sequence (the poster is the same every render — its content hash stays put). */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

/** The full-moon night of the festival, «អកអំបុក និងសំពះព្រះខែ» (founder, 23/11/2026 — on his artwork). */
export const OK_AMBOK_LINES = { kicker: "អបអរសាទរ", title: "ពិធីអកអំបុក និងសំពះព្រះខែ", rites: "ថ្ងៃពេញបូណ៌មី ២៤ វិច្ឆិកា ២០២៦" } as const

/**
 * On the founder's artwork: the greeting in gold on its night sky, the brand frame on top, the picture untouched. A
 * `pill` sits on the header's right; without one (the moon is there) the brand stands alone.
 */
/** Where the greeting sits on an artwork (baselines, and the centre line). */
const ARTWORK_TEXT = { kicker: 262, title: 360, rule: 398, rites: 458, cx: W / 2 }

/**
 * New Year on the founder's artwork (founder, 31/12/2026): the picture untouched; the brand header and the pill on its
 * calm top band, the greeting in gold and the date chip under it, the blessing on the calm band below the year, the
 * brand footer. The year on the artwork is the poster's year only — another year falls back to the drawn design.
 */
function newYearArtworkPoster(d: NationalDay, day: string, art: Image): { png: Buffer; truncated: boolean } {
  const canvas = createCanvas(W, H)
  const ctx = numerals(d, canvas.getContext("2d"))
  const text = nationalPosterLines(d, day)
  let truncated = false
  drawCover(ctx, art, 0, 0, W, H)
  drawHeader(ctx, { text: text.pill, icon: "calendar" })

  ctx.textAlign = "center"
  ctx.textBaseline = "alphabetic"
  ctx.font = `700 66px ${FAMILIES}`
  const gold = ctx.createLinearGradient(0, 160, 0, 230)
  gold.addColorStop(0, "#fef3c7")
  gold.addColorStop(0.5, "#fcd34d")
  gold.addColorStop(1, "#d4a017")
  ctx.shadowColor = "rgba(0,0,0,0.35)"
  ctx.shadowBlur = 14
  ctx.shadowOffsetY = 3
  ctx.fillStyle = gold
  ctx.fillText(text.title, W / 2, 218)
  ctx.shadowColor = "transparent"
  ctx.shadowOffsetY = 0
  if (ctx.measureText(text.title).width > W - 2 * PAD) truncated = true

  ctx.font = `600 28px ${FAMILIES}`
  const chipW = ctx.measureText(text.date).width + 52
  roundRect(ctx, (W - chipW) / 2, 244, chipW, 46, 23)
  ctx.fillStyle = "rgba(6,40,30,0.35)"
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = "rgba(251,191,36,0.6)"
  ctx.stroke()
  ctx.fillStyle = "#fde68a"
  ctx.fillText(text.date, W / 2, 276)

  // The blessing on the calm band under the year's reflection.
  ctx.font = `500 34px ${FAMILIES}`
  const lines = wrap(ctx, text.message, W - 2 * PAD - 20, 3)
  if (lines.at(-1)?.endsWith("…")) truncated = true
  let by = 800
  ctx.fillStyle = "#ecfdf5"
  ctx.shadowColor = "rgba(0,0,0,0.35)"
  ctx.shadowBlur = 8
  for (const line of lines) {
    ctx.fillText(line, W / 2, by)
    by += 52
  }
  ctx.shadowColor = "transparent"
  if (by - 52 > FRAME.footerTop - 20) truncated = true

  drawFooter(ctx)
  return { png: canvas.toBuffer("image/png"), truncated }
}

function artworkPoster(d: NationalDay, art: Image, L: { kicker: string; title: string; rites: string; pill?: string }, at: { kicker: number; title: number; rule: number; rites: number; cx: number } = ARTWORK_TEXT): { png: Buffer; truncated: boolean } {
  const canvas = createCanvas(W, H)
  const ctx = numerals(d, canvas.getContext("2d"))
  let truncated = false
  drawCover(ctx, art, 0, 0, W, H)
  // the brand band fades in under the lanterns
  const fade = ctx.createLinearGradient(0, FRAME.footerTop - 70, 0, FRAME.footerTop + 10)
  fade.addColorStop(0, "rgba(6,40,30,0)")
  fade.addColorStop(1, "rgba(6,40,30,0.92)")
  ctx.fillStyle = fade
  ctx.fillRect(0, FRAME.footerTop - 70, W, 80)
  ctx.fillStyle = "rgba(6,40,30,0.92)"
  ctx.fillRect(0, FRAME.footerTop + 10, W, H - FRAME.footerTop)

  if (L.pill) drawHeader(ctx, { text: L.pill, icon: "calendar" })
  else {
    const mark = 64
    const top = 60
    const logo = posterMascot()
    if (logo) {
      ctx.save()
      roundRect(ctx, PAD, top, mark, mark, 18)
      ctx.clip()
      ctx.drawImage(logo, PAD, top, mark, mark)
      ctx.restore()
    }
    ctx.textAlign = "left"
    ctx.textBaseline = "alphabetic"
    ctx.shadowColor = "rgba(0,0,0,0.5)"
    ctx.shadowBlur = 10
    ctx.font = `700 34px ${FAMILIES}`
    ctx.fillStyle = "#ffffff"
    ctx.fillText("អេប លុយឆ្លាត", PAD + mark + 18, top + 32)
    const nameW = ctx.measureText("អេប លុយឆ្លាត").width
    ctx.font = `500 20px ${FAMILIES}`
    ctx.fillStyle = "rgba(209,250,229,0.9)"
    drawSpread(ctx, "App Luy Chlat", PAD + mark + 18, top + 58, nameW)
    ctx.shadowColor = "transparent"
  }

  ctx.textAlign = "center"
  ctx.textBaseline = "alphabetic"
  ctx.font = `600 38px ${FAMILIES}`
  ctx.fillStyle = "#fef3c7"
  ctx.shadowColor = "rgba(0,0,0,0.5)"
  ctx.shadowBlur = 12
  ctx.fillText(L.kicker, at.cx, at.kicker)
  ctx.shadowColor = "transparent"
  let size = 80
  ctx.font = `700 ${size}px ${FAMILIES}`
  while (ctx.measureText(L.title).width > 700 && size > 56) ctx.font = `700 ${--size}px ${FAMILIES}`
  if (ctx.measureText(L.title).width > 700) truncated = true
  const gold = ctx.createLinearGradient(0, at.title - 70, 0, at.title + 20)
  gold.addColorStop(0, "#fef3c7")
  gold.addColorStop(0.5, "#fcd34d")
  gold.addColorStop(1, "#d4a017")
  ctx.shadowColor = "rgba(0,0,0,0.45)"
  ctx.shadowBlur = 16
  ctx.shadowOffsetY = 4
  ctx.fillStyle = gold
  ctx.fillText(L.title, at.cx, at.title)
  ctx.shadowColor = "transparent"
  // a thin gold rule, then the three rites
  ctx.fillStyle = "rgba(252,211,77,0.7)"
  ctx.fillRect(at.cx - 60, at.rule, 120, 2)
  ctx.font = `500 34px ${FAMILIES}`
  ctx.fillStyle = "#fde68a"
  ctx.shadowColor = "rgba(0,0,0,0.5)"
  ctx.shadowBlur = 12
  ctx.fillText(L.rites, at.cx, at.rites)
  ctx.shadowColor = "transparent"

  drawFooter(ctx)
  return { png: canvas.toBuffer("image/png"), truncated }
}

function waterFestivalPoster(d: NationalDay): { png: Buffer; truncated: boolean } {
  if (assets.waterFestival) return artworkPoster(d, assets.waterFestival, WATER_FESTIVAL_LINES)
  const canvas = createCanvas(W, H)
  const ctx = numerals(d, canvas.getContext("2d"))
  const L = WATER_FESTIVAL_LINES
  const rnd = seeded(23112026)
  let truncated = false

  // Warm paper.
  const paper = ctx.createLinearGradient(0, 0, 0, 700)
  paper.addColorStop(0, "#fbf4e4")
  paper.addColorStop(1, "#f3e2bf")
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(120,90,40,${0.03 + rnd() * 0.05})`
    ctx.fillRect(rnd() * W, rnd() * H, 1.6, 1.6)
  }
  // a pale full moon behind the title
  const moon = ctx.createRadialGradient(880, 300, 10, 880, 300, 120)
  moon.addColorStop(0, "rgba(255,251,235,0.95)")
  moon.addColorStop(0.55, "rgba(253,230,138,0.55)")
  moon.addColorStop(1, "rgba(253,230,138,0)")
  ctx.fillStyle = moon
  ctx.fillRect(740, 160, 280, 280)

  const mark = 64
  const top = 60
  const logo = posterMascot()
  if (logo) {
    ctx.save()
    roundRect(ctx, PAD, top, mark, mark, 18)
    ctx.clip()
    ctx.drawImage(logo, PAD, top, mark, mark)
    ctx.restore()
  }
  ctx.textAlign = "left"
  ctx.textBaseline = "alphabetic"
  ctx.font = `700 34px ${FAMILIES}`
  ctx.fillStyle = "#0b3d2e"
  ctx.fillText("អេប លុយឆ្លាត", PAD + mark + 18, top + 32)
  const nameW = ctx.measureText("អេប លុយឆ្លាត").width
  ctx.font = `500 20px ${FAMILIES}`
  ctx.fillStyle = "#4b6b5c"
  drawSpread(ctx, "App Luy Chlat", PAD + mark + 18, top + 58, nameW)
  ctx.font = `700 28px ${FAMILIES}`
  const pillW = ctx.measureText(L.pill).width + 56
  roundRect(ctx, W - PAD - pillW, top + 6, pillW, 54, 27)
  ctx.fillStyle = "#0b3d2e"
  ctx.fill()
  ctx.fillStyle = "#fef3c7"
  ctx.textAlign = "center"
  ctx.fillText(L.pill, W - PAD - pillW / 2, top + 43)

  // The greeting.
  ctx.textAlign = "center"
  ctx.textBaseline = "alphabetic"
  ctx.font = `700 36px ${FAMILIES}`
  ctx.fillStyle = "#8a6a14"
  ctx.fillText(L.kicker, W / 2, 205)
  let size = 76
  ctx.font = `700 ${size}px ${FAMILIES}`
  while (ctx.measureText(L.title).width > W - 2 * PAD && size > 56) ctx.font = `700 ${--size}px ${FAMILIES}`
  if (ctx.measureText(L.title).width > W - 2 * PAD) truncated = true
  ctx.fillStyle = "#0b4a36"
  ctx.fillText(L.title, W / 2, 300)
  ctx.font = `500 34px ${FAMILIES}`
  ctx.fillStyle = "#3d4a3a"
  ctx.fillText(L.rites, W / 2, 368)

  // Painted blobs: soft-edged, layered.
  const blob = (x: number, y: number, r: number, color: string, blur = 18) => {
    ctx.save()
    ctx.shadowColor = color
    ctx.shadowBlur = blur
    ctx.fillStyle = color
    for (let k = 0; k < 5; k++) {
      ctx.beginPath()
      ctx.arc(x + (rnd() - 0.5) * r, y + (rnd() - 0.5) * r * 0.6, r * (0.45 + rnd() * 0.3), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  // The riverside trees.
  const greens = ["rgba(74,124,58,0.85)", "rgba(96,148,70,0.8)", "rgba(58,104,52,0.85)", "rgba(132,170,86,0.7)"]
  for (let i = 0; i < 34; i++) blob(rnd() * W, 520 + rnd() * 90, 50 + rnd() * 40, greens[i % 4])
  for (let i = 0; i < 8; i++) blob(rnd() * W, 560 + rnd() * 40, 22, "rgba(236,138,170,0.7)", 10) // flowering trees

  // Flags and lamp posts along the bank.
  for (const x of [150, 560, 960]) {
    ctx.fillStyle = "#f8fafc"
    ctx.fillRect(x - 3, 470, 6, 200)
    if (assets.flag) {
      ctx.save()
      ctx.translate(x + 3, 476)
      ctx.transform(1, 0.06, 0, 1, 0, 0)
      ctx.drawImage(assets.flag, 0, 0, 120, 76)
      ctx.restore()
    }
  }
  for (const x of [60, 360, 760]) {
    ctx.fillStyle = "#f1e6cc"
    ctx.fillRect(x - 4, 560, 8, 110)
    const g = ctx.createRadialGradient(x, 552, 0, x, 552, 40)
    g.addColorStop(0, "rgba(255,237,160,0.95)")
    g.addColorStop(1, "rgba(255,237,160,0)")
    ctx.fillStyle = g
    ctx.fillRect(x - 40, 512, 80, 80)
    ctx.fillStyle = "#fde68a"
    ctx.beginPath()
    ctx.arc(x, 552, 13, 0, Math.PI * 2)
    ctx.fill()
  }

  // Families cheering behind the balustrade.
  const skins = ["#e8b48a", "#d69a6e", "#c98a5e", "#f0c39c"]
  const shirts = ["#f8fafc", "#60a5fa", "#f472b6", "#fbbf24", "#a78bfa", "#34d399", "#f87171", "#fef3c7"]
  for (let i = 0; i < 46; i++) {
    const x = 10 + i * 23.5 + rnd() * 8
    const tall = rnd() < 0.3 ? 14 : 0
    const y = 650 - tall - rnd() * 6
    ctx.fillStyle = shirts[Math.floor(rnd() * shirts.length)]
    roundRect(ctx, x - 11, y - 6, 22, 30, 8)
    ctx.fill()
    ctx.fillStyle = skins[i % 4]
    ctx.beginPath()
    ctx.arc(x, y - 16, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#2b2118"
    ctx.beginPath()
    ctx.arc(x, y - 19, 9, Math.PI, Math.PI * 2)
    ctx.fill()
    if (rnd() < 0.3) {
      ctx.strokeStyle = skins[i % 4]
      ctx.lineWidth = 4
      ctx.lineCap = "round"
      ctx.beginPath()
      ctx.moveTo(x + 8, y)
      ctx.lineTo(x + 14, y - 30)
      ctx.stroke()
    }
  }
  // the white balustrade
  ctx.fillStyle = "#f8f5ee"
  ctx.fillRect(0, 668, W, 10)
  ctx.fillRect(0, 700, W, 14)
  for (let x = 6; x < W; x += 16) {
    ctx.fillStyle = "#ece6d8"
    roundRect(ctx, x, 678, 8, 22, 4)
    ctx.fill()
  }
  for (let x = 0; x < W; x += 120) {
    ctx.fillStyle = "#fbf8f2"
    ctx.fillRect(x, 660, 16, 54)
  }
  ctx.fillStyle = "rgba(120,110,90,0.35)"
  ctx.fillRect(0, 714, W, 6)

  // The river.
  const river = ctx.createLinearGradient(0, 720, 0, FRAME.footerTop)
  river.addColorStop(0, "#5cc3c0")
  river.addColorStop(1, "#2d8c94")
  ctx.fillStyle = river
  ctx.fillRect(0, 720, W, FRAME.footerTop - 720)
  ctx.strokeStyle = "rgba(255,255,255,0.35)"
  ctx.lineCap = "round"
  for (let i = 0; i < 40; i++) {
    const x = rnd() * W
    const y = 730 + rnd() * 190
    ctx.lineWidth = 1.5 + rnd() * 2
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 20 + rnd() * 40, y)
    ctx.stroke()
  }

  // The racing boat.
  const x0 = 70
  const x1 = 1010
  const by = 840
  const hullPath = () => {
    ctx.beginPath()
    ctx.moveTo(x0 - 20, by - 46)
    ctx.quadraticCurveTo(x0 + 20, by - 8, x0 + 90, by - 6)
    ctx.lineTo(x1 - 80, by - 8)
    ctx.quadraticCurveTo(x1 - 10, by - 14, x1 + 10, by - 52)
    ctx.quadraticCurveTo(x1, by + 12, x1 - 70, by + 22)
    ctx.lineTo(x0 + 80, by + 22)
    ctx.quadraticCurveTo(x0 + 10, by + 18, x0 - 20, by - 46)
    ctx.closePath()
  }
  // the rowers first (the hull hides their legs)
  const rowers = 15
  for (let i = 0; i < rowers; i++) {
    const x = x0 + 120 + i * ((x1 - x0 - 200) / (rowers - 1))
    const y = by - 10
    // body (red shirt, leaning forward)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.28)
    ctx.fillStyle = "#d9343a"
    roundRect(ctx, -15, -52, 30, 50, 10)
    ctx.fill()
    ctx.restore()
    // head, hair, krama headband
    const hx = x - 15
    const hy = y - 64
    ctx.fillStyle = skins[i % 4]
    ctx.beginPath()
    ctx.arc(hx, hy, 12, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#1f1a16"
    ctx.beginPath()
    ctx.arc(hx, hy - 3, 12, Math.PI * 1.05, Math.PI * 1.95)
    ctx.fill()
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = k % 2 ? "#ffffff" : "#d9343a"
      ctx.fillRect(hx - 12 + k * 4, hy - 8, 4, 5)
    }
    ctx.fillStyle = "#d9343a"
    ctx.beginPath()
    ctx.moveTo(hx + 11, hy - 7)
    ctx.lineTo(hx + 22, hy - 12)
    ctx.lineTo(hx + 20, hy - 3)
    ctx.closePath()
    ctx.fill()
  }
  // the hull: red, yellow and green stripes
  ctx.save()
  hullPath()
  ctx.clip()
  for (const [color, top, h] of [["#c62828", by - 60, 30], ["#facc15", by - 30 + 6, 10], ["#16a34a", by - 14 + 6, 12], ["#7c2d12", by + 4, 30]] as const) {
    ctx.fillStyle = color
    ctx.fillRect(0, top, W, h)
  }
  ctx.restore()
  hullPath()
  ctx.lineWidth = 3
  ctx.strokeStyle = "#5b1a0a"
  ctx.stroke()
  // the paddles, held over the side and dipped in the river, with their splash
  for (let i = 0; i < rowers; i++) {
    const x = x0 + 120 + i * ((x1 - x0 - 200) / (rowers - 1))
    const y = by - 10
    ctx.strokeStyle = skins[i % 4]
    ctx.lineWidth = 7
    ctx.lineCap = "round"
    ctx.beginPath()
    ctx.moveTo(x - 6, y - 40)
    ctx.lineTo(x - 18, y - 16)
    ctx.stroke()
    ctx.strokeStyle = "#7a4a1f"
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(x - 6, y - 34)
    ctx.lineTo(x - 40, y + 52)
    ctx.stroke()
    ctx.fillStyle = "#a0692f"
    ctx.save()
    ctx.translate(x - 42, y + 56)
    ctx.rotate(0.37)
    roundRect(ctx, -8, -8, 16, 32, 7)
    ctx.fill()
    ctx.restore()
    ctx.strokeStyle = "rgba(255,255,255,0.9)"
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(x - 44, y + 62, 16, Math.PI * 1.05, Math.PI * 1.95)
    ctx.stroke()
  }
  // the prow's eye and garland
  ctx.fillStyle = "#fff"
  ctx.beginPath()
  ctx.ellipse(x0 + 30, by - 18, 9, 6, -0.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = "#111"
  ctx.beginPath()
  ctx.arc(x0 + 31, by - 18, 3.5, 0, Math.PI * 2)
  ctx.fill()
  for (const [c, dx] of [["#f472b6", 0], ["#facc15", 9], ["#ef4444", 18], ["#22c55e", 27]] as const) {
    ctx.strokeStyle = c
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.moveTo(x0 - 16 + dx * 0.3, by - 40)
    ctx.lineTo(x0 - 26 + dx * 0.4, by + 10 + dx)
    ctx.stroke()
  }
  blob(x0 - 18, by - 46, 13, "rgba(244,114,182,0.95)", 6)
  // the wake
  ctx.strokeStyle = "rgba(255,255,255,0.8)"
  ctx.lineWidth = 3
  for (let i = 0; i < 18; i++) {
    const x = x0 + 40 + rnd() * (x1 - x0)
    ctx.beginPath()
    ctx.arc(x, by + 30, 10 + rnd() * 12, Math.PI * 1.1, Math.PI * 1.9)
    ctx.stroke()
  }

  // The brand band.
  ctx.fillStyle = "#0b3d2e"
  ctx.fillRect(0, FRAME.footerTop, W, H - FRAME.footerTop)
  drawFooter(ctx)
  return { png: canvas.toBuffer("image/png"), truncated }
}

// With the official portrait (founder, 20/10/2026): 1080 x 1350, the arched gold frame; nothing above His Majesty (no crest, no brand).

const PW = 1080
const PH = 1350

/** The arch: a rectangle whose top is a half circle. */
function archPath(ctx: SKRSContext2D, x: number, y: number, w: number, h: number) {
  const r = w / 2
  ctx.beginPath()
  ctx.moveTo(x, y + r)
  ctx.arc(x + r, y + r, r, Math.PI, 0)
  ctx.lineTo(x + w, y + h)
  ctx.lineTo(x, y + h)
  ctx.closePath()
}

/** The picture filling the box from its top (the face is in the upper third, README.txt). */
function drawCover(ctx: SKRSContext2D, img: Image, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / img.width, h / img.height)
  const dw = img.width * scale
  ctx.drawImage(img, x + (w - dw) / 2, y, dw, img.height * scale)
}

/** The bottom of the blessing band; with lines at most 800 px wide they stay clear of the kbach corner ornaments. */
const BLESSING_BAND_BOTTOM = 1090

/** The widest the top title may be: clear of the kbach corner ornaments at the top. */
const TITLE_TOP_WIDTH = 560
/** The occasion's title: under the portrait (founder, 20/10/2026, after trying it on top) or at the top centre. */
export const TITLE_POSITION: "top" | "below" = "below"

function portraitPoster(d: NationalDay, day: string, art: ReturnType<typeof nationalAssetsFor>): { png: Buffer; truncated: boolean } {
  const canvas = createCanvas(PW, PH)
  const ctx = numerals(d, canvas.getContext("2d"))
  const text = nationalPosterLines(d, day)
  let truncated = false

  if (art.backdrop) {
    // The founder's photographic royal backdrop (founder, 20/10/2026 — «the flat vector silhouettes look like crude
    // clipart»): full bleed, then a deep emerald veil under the text so every line reads cleanly.
    const scale = Math.max(PW / art.backdrop.width, PH / art.backdrop.height)
    const bw = art.backdrop.width * scale
    const bh = art.backdrop.height * scale
    ctx.drawImage(art.backdrop, (PW - bw) / 2, (PH - bh) / 2, bw, bh)
    // A soft oval of deep emerald behind the text only — the gold corners of the kbach frame stay bright.
    ctx.save()
    ctx.translate(PW / 2, 1010)
    ctx.scale(1, 0.62)
    const veil = ctx.createRadialGradient(0, 0, 0, 0, 0, 470)
    veil.addColorStop(0, "rgba(2,44,34,0.72)")
    veil.addColorStop(0.7, "rgba(2,44,34,0.45)")
    veil.addColorStop(1, "rgba(2,44,34,0)")
    ctx.fillStyle = veil
    ctx.fillRect(-PW / 2, -470, PW, 940)
    ctx.restore()
  } else {
    // Without it: deep royal emerald with a gold glow behind the portrait — never drawn clipart.
    const bg = ctx.createLinearGradient(0, 0, PW * 0.3, PH)
    bg.addColorStop(0, "#052e26")
    bg.addColorStop(0.55, "#064e3b")
    bg.addColorStop(1, "#047857")
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, PW, PH)
    const glow = ctx.createRadialGradient(PW / 2, 430, 0, PW / 2, 430, 560)
    glow.addColorStop(0, "rgba(253,230,138,0.28)")
    glow.addColorStop(1, "rgba(253,230,138,0)")
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, PW, PH)
  }

  // The brand, top left.
  // Royal protocol (founder, 20/10/2026): nothing above His Majesty — no brand («placing the commercial rabbit brand logo
  // directly above the King's head is completely unacceptable») and no crest («we cannot place any logo directly above
  // the King's head; the official ceremonial portrait … is already complete and majestic on its own»). The upper area is
  // the open kbach tapestry and its golden glow; the portrait in the arch is the one focal point; the brand signs off in
  // the footer only.
  ctx.textBaseline = "alphabetic"
  // The arch (founder, 20/10/2026 — «the photo feels too big; it spoils the poster's quality»): 390 × 470, so the
  // official portrait (277 × 396 at source) is magnified ~1.4× instead of ~1.7× — sharper, with more air around it.
  const fw = 390
  const fh = 470
  // Where the occasion's gold title goes (founder, 20/10/2026): at the top centre above the arch, or under the portrait
  // (TITLE_POSITION). On top it stays between the corner ornaments (at most TITLE_TOP_WIDTH wide).
  const width = PW - 2 * 80
  ctx.textAlign = "center"
  const titleOnTop = TITLE_POSITION === "top"
  if (titleOnTop) {
    let titleSize = 50
    ctx.font = `700 ${titleSize}px ${FAMILIES}`
    while (titleSize > 38 && ctx.measureText(text.title).width > TITLE_TOP_WIDTH) ctx.font = `700 ${--titleSize}px ${FAMILIES}`
    const top = wrap(ctx, text.title, TITLE_TOP_WIDTH, 1)
    if (top.at(-1)?.endsWith("…")) truncated = true
    ctx.fillStyle = "#fcd34d"
    ctx.fillText(top[0] ?? "", PW / 2, 122)
  }
  const fy = titleOnTop ? 200 : 140

  // The portrait in the arched gold frame.
  const fx = (PW - fw) / 2
  ctx.save()
  archPath(ctx, fx, fy, fw, fh)
  ctx.clip()
  ctx.fillStyle = "#022c22"
  ctx.fillRect(fx, fy, fw, fh)
  drawCover(ctx, art.portrait!, fx, fy, fw, fh)
  ctx.restore()
  const rim = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh)
  rim.addColorStop(0, "#fde68a")
  rim.addColorStop(0.5, "#d97706")
  rim.addColorStop(1, "#fcd34d")
  archPath(ctx, fx, fy, fw, fh)
  ctx.lineWidth = 10
  ctx.strokeStyle = rim
  ctx.stroke()
  archPath(ctx, fx - 16, fy - 16, fw + 32, fh + 32)
  ctx.lineWidth = 2
  ctx.strokeStyle = "rgba(253,230,138,0.7)"
  ctx.stroke()

  // Below the portrait, centred: the title (when it is not on top), the royal name, the date chip, the blessing.
  let y = fy + fh + (titleOnTop ? 82 : 80)
  if (!titleOnTop) {
    ctx.font = `700 52px ${FAMILIES}`
    ctx.fillStyle = "#fcd34d"
    const below = wrap(ctx, text.title, width, 2)
    if (below.at(-1)?.endsWith("…")) truncated = true
    for (const line of below) {
      ctx.fillText(line, PW / 2, y)
      y += 68
    }
  }
  if (text.subtitle) {
    ctx.font = `600 30px ${FAMILIES}`
    ctx.fillStyle = "#ffffff"
    const sub = wrap(ctx, text.subtitle, width, 3)
    if (sub.at(-1)?.endsWith("…")) truncated = true
    for (const line of sub) {
      ctx.fillText(line, PW / 2, y)
      y += 44
    }
  }
  y += 4
  ctx.font = `600 28px ${FAMILIES}`
  const chipW = Math.min(width, ctx.measureText(text.date).width + 52)
  roundRect(ctx, (PW - chipW) / 2, y - 4, chipW, 52, 26)
  ctx.fillStyle = "rgba(251,191,36,0.16)"
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = "rgba(251,191,36,0.65)"
  ctx.stroke()
  ctx.fillStyle = "#fde68a"
  ctx.fillText(text.date, PW / 2, y + 31)
  y += 52 + 54

  const footer = PH - 92
  if (d.posterMessage) {
    // The short blessing (founder, 20/10/2026): its own lines, larger (30 → 28 px, the largest that fits), centred in
    // the band between the date chip and the bottom corner ornaments (BLESSING_BAND_BOTTOM) so the poster breathes and
    // no line touches the kbach corners.
    const given = text.message.split("\n")
    const lineWidth = PW - 2 * 140
    let size = 30
    ctx.font = `500 ${size}px ${FAMILIES}`
    while (size > 26 && given.some((l) => ctx.measureText(l).width > lineWidth)) ctx.font = `500 ${--size}px ${FAMILIES}`
    const lead = Math.round(size * 1.7)
    const lines = given.flatMap((l) => wrap(ctx, l, lineWidth, 2))
    if (lines.some((l) => l.endsWith("…"))) truncated = true
    const space = Math.min(footer - 18, BLESSING_BAND_BOTTOM) - (y - 30)
    let by = y - 30 + (space - lines.length * lead) / 2 + size
    ctx.fillStyle = "#ecfdf5"
    for (const line of lines) {
      ctx.fillText(line, PW / 2, by)
      by += lead
    }
  } else {
    // The blessing, 27 px, centred, in whole lines (no royal phrase split — ROYAL_UNBREAKABLE).
    const bodyWidth = PW - 2 * 130
    const lead = 44
    ctx.font = `500 27px ${FAMILIES}`
    ctx.fillStyle = "#ecfdf5"
    let lines = wrap(ctx, text.message, bodyWidth, 5)
    while (y + lines.length * lead > footer - 20 && lines.length > 2) lines = wrap(ctx, text.message, bodyWidth, lines.length - 1)
    if (lines.at(-1)?.endsWith("…")) truncated = true
    for (const line of lines) {
      ctx.fillText(line, PW / 2, y)
      y += lead
    }
  }

  // The footer — the only place of the brand: a gold rule, then [mascot] «អេប លុយឆ្លាត · app.luychlat.com», centred.
  ctx.strokeStyle = "rgba(253,230,138,0.35)"
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(300, footer - 18)
  ctx.lineTo(PW - 300, footer - 18)
  ctx.stroke()
  const mascot = posterMascot()
  const brand = "អេប លុយឆ្លាត · app.luychlat.com"
  ctx.font = `600 26px ${FAMILIES}`
  const icon = mascot ? 38 : 0
  const gap = mascot ? 12 : 0
  const total = icon + gap + ctx.measureText(brand).width
  const bx = (PW - total) / 2
  if (mascot) ctx.drawImage(mascot, bx, footer + 3, icon, icon)
  ctx.textAlign = "left"
  ctx.fillStyle = "#fde68a"
  ctx.fillText(brand, bx + icon + gap, footer + 31)

  return { png: canvas.toBuffer("image/png"), truncated }
}

// Independence Day (founder, 6/11/2026 — «big national days never go out as text», after the CBC 2025 reference): the
// Independence Monument rising from the foot of the poster, the national flag waving behind it, the large gold title
// on top, the dates as a gold chip, the blessing and the brand in the footer. Real photos only, never drawn clipart.

/** The flag drawn in thin vertical strips on a gentle sine, with soft light and shade, so it waves. */
function wavingFlag(ctx: SKRSContext2D, img: Image, x: number, y: number, w: number) {
  const h = (w * img.height) / img.width
  const strip = 3
  const amp = h * 0.11
  for (let sx = 0; sx < w; sx += strip) {
    const t = sx / w
    const phase = t * Math.PI * 2.6 + 0.6
    const dy = Math.sin(phase) * amp * (0.35 + 0.65 * t) // the hoist side stays nearly still
    ctx.drawImage(img, (sx / w) * img.width, 0, (strip / w) * img.width + 1, img.height, x + sx, y + dy, strip + 0.6, h)
    const light = Math.cos(phase) // the folds: lighter where the cloth faces the light
    ctx.fillStyle = light > 0 ? `rgba(255,255,255,${(0.2 * light).toFixed(3)})` : `rgba(0,0,0,${(-0.3 * light).toFixed(3)})`
    ctx.fillRect(x + sx, y + dy, strip + 0.6, h)
  }
  return h
}

function monumentPoster(d: NationalDay, day: string): { png: Buffer; truncated: boolean } {
  const canvas = createCanvas(PW, PH)
  const ctx = numerals(d, canvas.getContext("2d"))
  const text = nationalPosterLines(d, day)
  const monument = assets.monumentPhoto!
  const flag = assets.flag!
  let truncated = false

  // Deep royal emerald, lighter at the top like an open sky, a warm gold glow behind the monument's spire.
  const bg = ctx.createLinearGradient(0, 0, 0, PH)
  bg.addColorStop(0, "#0b6b4f")
  bg.addColorStop(0.45, "#065f46")
  bg.addColorStop(1, "#022c22")
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, PW, PH)
  const glow = ctx.createRadialGradient(PW / 2, 560, 0, PW / 2, 560, 620)
  glow.addColorStop(0, "rgba(253,230,138,0.30)")
  glow.addColorStop(1, "rgba(253,230,138,0)")
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, PW, PH)

  ctx.textAlign = "center"
  ctx.textBaseline = "alphabetic"
  const width = PW - 2 * 90

  // The kicker and the large gold title.
  ctx.font = `600 34px ${FAMILIES}`
  ctx.fillStyle = "#ecfdf5"
  ctx.fillText("អបអរសាទរ", PW / 2, 112)
  let size = 92
  ctx.font = `800 ${size}px ${FAMILIES}`
  while (size > 60 && ctx.measureText(text.title).width > width) ctx.font = `800 ${--size}px ${FAMILIES}`
  const title = wrap(ctx, text.title, width, 1)
  if (title.at(-1)?.endsWith("…")) truncated = true
  ctx.save()
  ctx.shadowColor = "rgba(0,0,0,0.35)"
  ctx.shadowBlur = 18
  ctx.shadowOffsetY = 4
  const gold = ctx.createLinearGradient(0, 130, 0, 230)
  gold.addColorStop(0, "#fef3c7")
  gold.addColorStop(0.5, "#fcd34d")
  gold.addColorStop(1, "#f59e0b")
  ctx.fillStyle = gold
  ctx.fillText(title[0] ?? "", PW / 2, 222)
  ctx.restore()

  // The dates as a gold chip.
  ctx.font = `600 30px ${FAMILIES}`
  const chipW = Math.min(width, ctx.measureText(text.date).width + 56)
  const chipY = 262
  roundRect(ctx, (PW - chipW) / 2, chipY, chipW, 56, 28)
  ctx.fillStyle = "rgba(2,44,34,0.45)"
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = "rgba(251,191,36,0.7)"
  ctx.stroke()
  ctx.fillStyle = "#fde68a"
  ctx.fillText(text.date, PW / 2, chipY + 38)

  // The flag waving behind the monument, to its right; then the monument, its foot fading into the blessing band.
  const quiet = !text.message.trim() // no blessing line (Independence Day, founder 6/11/2026): the monument stands taller
  const mh = quiet ? 960 : 900
  const mw = (monument.width * mh) / monument.height
  const my = 345
  wavingFlag(ctx, flag, PW / 2 + 30, my + 240, 420)
  ctx.drawImage(monument, (PW - mw) / 2, my, mw, mh)

  // A deep emerald band under the blessing so every line reads cleanly over the monument's foot.
  const footer = PH - 92
  const bandTop = quiet ? 1150 : 1060
  const veil = ctx.createLinearGradient(0, bandTop - 120, 0, PH)
  veil.addColorStop(0, "rgba(2,44,34,0)")
  veil.addColorStop(0.35, "rgba(2,44,34,0.88)")
  veil.addColorStop(1, "rgba(2,44,34,0.98)")
  ctx.fillStyle = veil
  ctx.fillRect(0, bandTop - 120, PW, PH - bandTop + 120)

  // The blessing, centred, in whole lines.
  ctx.font = `500 29px ${FAMILIES}`
  ctx.fillStyle = "#ecfdf5"
  const lead = 46
  // The founder's own lines when given (no lone last word), else wrapped.
  const lines = quiet ? [] : text.message.split("\n").flatMap((l) => wrap(ctx, l, PW - 2 * 100, 2))
  if (lines.some((l) => l.endsWith("…"))) truncated = true
  let by = bandTop + Math.max(36, (footer - 30 - bandTop - lines.length * lead) / 2 + 24)
  for (const line of lines) {
    ctx.fillText(line, PW / 2, by)
    by += lead
  }
  if (by - lead > footer - 30) truncated = true

  // The footer — the brand: a gold rule, then [mascot] «អេប លុយឆ្លាត · app.luychlat.com», centred.
  ctx.strokeStyle = "rgba(253,230,138,0.35)"
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(300, footer - 18)
  ctx.lineTo(PW - 300, footer - 18)
  ctx.stroke()
  const mascot = posterMascot()
  const brand = "អេប លុយឆ្លាត · app.luychlat.com"
  ctx.font = `600 26px ${FAMILIES}`
  const icon = mascot ? 38 : 0
  const gap = mascot ? 12 : 0
  const total = icon + gap + ctx.measureText(brand).width
  const bx = (PW - total) / 2
  if (mascot) ctx.drawImage(mascot, bx, footer + 3, icon, icon)
  ctx.textAlign = "left"
  ctx.fillStyle = "#fde68a"
  ctx.fillText(brand, bx + icon + gap, footer + 31)

  return { png: canvas.toBuffer("image/png"), truncated }
}
