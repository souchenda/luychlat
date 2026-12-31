"use client"

import { SparklesIcon, XIcon } from "lucide-react"
import { useSearchParams } from "next/navigation"
import { Suspense, useEffect, useState } from "react"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { activeCountdown, cambodiaMidnight, countdownShownKey, pad2, remaining, type Countdown, type CountdownKey } from "@/lib/countdown"
import { todayDate } from "@/lib/debts"
import type { MessageKey } from "@/lib/i18n/dictionaries"
import { useT } from "@/lib/i18n/use-t"

const GOLD = "#E2B354"

/** `?countdown=new_year` / `?countdown=khmer_new_year` shows the next one on any day, for checking it (never stored). */
function previewOf(param: string | null, now: number): Countdown | null {
  if (param !== "new_year" && param !== "khmer_new_year") return null
  const y = new Date(now + 7 * 3_600_000).getUTCFullYear()
  if (param === "new_year") return { key: "new_year", year: y + 1, target: cambodiaMidnight(y + 1, 1, 1) }
  const thisYear = cambodiaMidnight(y, 4, 14)
  return thisYear > now ? { key: "khmer_new_year", year: y, target: thisYear } : { key: "khmer_new_year", year: y + 1, target: cambodiaMidnight(y + 1, 4, 14) }
}

/** Gold bursts and twinkling stars on the brand emerald — drawn, never a photo; still for reduced motion. */
function Fireworks() {
  const burst = (cx: number, cy: number, r: number, delay: string, color = GOLD) => (
    <g className="origin-center motion-safe:animate-pulse" style={{ animationDelay: delay, transformBox: "fill-box" }}>
      {Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2
        const x1 = cx + Math.cos(a) * r * 0.35
        const y1 = cy + Math.sin(a) * r * 0.35
        const x2 = cx + Math.cos(a) * r
        const y2 = cy + Math.sin(a) * r
        return (
          <g key={i}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.6} strokeLinecap="round" opacity={0.85} />
            <circle cx={x2} cy={y2} r={1.6} fill={color} />
          </g>
        )
      })}
    </g>
  )
  return (
    <svg viewBox="0 0 320 120" className="pointer-events-none absolute inset-x-0 top-0 h-auto w-full" aria-hidden>
      {burst(58, 46, 36, "0s")}
      {burst(246, 40, 26, "0.7s", "#A7F3D0")}
      {burst(302, 100, 14, "1.3s")}
      {burst(18, 104, 12, "1.9s", "#A7F3D0")}
      {[
        [24, 100],
        [150, 20],
        [300, 96],
        [190, 14],
        [92, 16],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={1.4} fill="#fff" className="motion-safe:animate-pulse" style={{ animationDelay: `${i * 0.4}s` }} />
      ))}
    </svg>
  )
}

/** Ticks once a second; the moment itself shows the wish. */
function useLeft(target: number | undefined) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!target) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [target])
  return target ? remaining(now, target) : null
}

function Digits({ left, size }: { left: NonNullable<ReturnType<typeof useLeft>>; size: "lg" | "sm" }) {
  const t = useT()
  const units: [number, MessageKey][] = [
    ...(left.days > 0 ? ([[left.days, "countdown.days"]] as [number, MessageKey][]) : []),
    [left.hours, "countdown.hours"],
    [left.minutes, "countdown.minutes"],
    [left.seconds, "countdown.seconds"],
  ]
  if (size === "sm") {
    const clock = [left.hours, left.minutes, left.seconds].map(pad2).join(":")
    return (
      <span className="font-mono text-base font-bold whitespace-nowrap tabular-nums">
        {left.days > 0 && `${left.days} ${t("countdown.days")} `}
        {clock}
      </span>
    )
  }
  return (
    <div className="flex items-start justify-center gap-2" role="timer" aria-live="off">
      {units.map(([n, unit], i) => (
        <div key={unit} className="flex items-start gap-2">
          {i > 0 && <span className="pt-2 text-3xl font-bold text-amber-200/60">:</span>}
          <div className="flex w-16 flex-col items-center">
            <span className="text-5xl leading-tight font-extrabold tabular-nums text-white">{pad2(n)}</span>
            <span className="text-xs text-emerald-100/80">{t(unit)}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function Splash({ c, open, onClose }: { c: Countdown; open: boolean; onClose: () => void }) {
  const t = useT()
  const left = useLeft(open ? c.target : undefined)
  if (!left) return null
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent showCloseButton={false} className="max-w-sm gap-0 overflow-hidden rounded-3xl border-amber-300/40 p-0 animate-in fade-in-0 zoom-in-95 duration-500">
        <div className="relative bg-[radial-gradient(ellipse_at_top,#10b981_0%,#064e3b_55%,#022c22_100%)] px-6 pt-14 pb-6 text-center">
          <Fireworks />
          <button type="button" onClick={onClose} aria-label={t("common.close")} className="absolute top-3 right-3 z-10 flex size-11 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur">
            <XIcon className="size-4" />
          </button>
          <p className="relative bg-linear-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-7xl leading-none font-black tracking-tight text-transparent drop-shadow">{c.year}</p>
          <DialogTitle className="relative mt-3 text-lg leading-snug font-semibold text-emerald-50">
            {left.done ? t("countdown.done", { year: c.year }) : t(`countdown.${c.key}.title` as MessageKey, { year: c.year })}
          </DialogTitle>
          {!left.done && (
            <div className="relative mt-3">
              <Digits left={left} size="lg" />
            </div>
          )}
          {c.key === "khmer_new_year" && !left.done && <p className="relative mt-2 text-[11px] text-emerald-100/70">{t("countdown.khmer_new_year.note")}</p>}
          <p className="relative mt-4 text-sm leading-relaxed text-emerald-50/90">{t(`countdown.${c.key}.body` as MessageKey, { last: c.year - 1 })}</p>
          <button
            type="button"
            onClick={onClose}
            className="relative mt-5 h-12 w-full rounded-2xl bg-linear-to-r from-amber-300 to-amber-400 text-base font-bold text-emerald-950 shadow-lg shadow-amber-500/20 transition-transform active:scale-[0.98]"
          >
            {t("countdown.continue")}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function CountdownInner() {
  const t = useT()
  const params = useSearchParams()
  // The app renders on the device only: the moment is known on the first render.
  const [c] = useState<Countdown | null>(() => previewOf(params.get("countdown"), Date.now()) ?? activeCountdown(Date.now()))
  const preview = !!params.get("countdown")
  const [open, setOpen] = useState(false)
  const left = useLeft(c?.target)

  // Full screen once a Cambodia day, on opening Home (stored the moment it opens: a refresh never brings it back).
  useEffect(() => {
    if (!c) return
    const key = countdownShownKey(c.key as CountdownKey)
    const today = todayDate()
    let shown: string | null = null
    try {
      shown = localStorage.getItem(key)
    } catch {}
    if (!preview && shown === today) return
    setOpen(true)
    try {
      if (!preview) localStorage.setItem(key, today)
    } catch {}
  }, [c, preview])

  if (!c || !left) return null
  return (
    <>
      {/* A standalone sibling below the hero (CLAUDE.md layout rule); one tap opens the full countdown again. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("countdown.open")}
        className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-linear-to-r from-emerald-900 to-emerald-700 px-4 py-2.5 text-left text-white shadow-sm transition-transform active:scale-[0.99] animate-in fade-in-0 slide-in-from-bottom-2 duration-500"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-300/20 text-amber-200">
          <SparklesIcon className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 text-sm leading-snug font-semibold">
          {left.done ? t("countdown.done", { year: c.year }) : t(`countdown.${c.key}.title` as MessageKey, { year: c.year })}
        </span>
        {!left.done && (
          <span className="text-amber-200">
            <Digits left={left} size="sm" />
          </span>
        )}
      </button>
      <Splash c={c} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** The New Year countdowns on Home (founder, 31/12/2026): the card, and the full screen once a day. */
export function NewYearCountdown() {
  return (
    <Suspense fallback={null}>
      <CountdownInner />
    </Suspense>
  )
}
