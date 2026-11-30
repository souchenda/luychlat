"use client"

import { ChevronDownIcon, LightbulbIcon } from "lucide-react"

import { Card } from "@/components/ui/card"
import { CHAPTERS, type GuideChapter } from "@/lib/guide/chapters"
import { pick } from "@/lib/i18n/dictionaries"
import type { Locale } from "@/lib/i18n/dictionaries"

/** The text of a chapter, without its <b> marks — for the guide's search. */
export const chapterText = (c: GuideChapter, locale: Locale) =>
  [c.title, c.lead, ...c.steps.map((s) => s.text), ...(c.tip ? [c.tip] : [])].map((b) => pick(b, locale).replace(/<[^>]+>/g, "")).join(" ")

/**
 * «ការណែនាំជារូបភាព» (founder, 30/11/2026): each chapter folds open to a screenshot with red numbers and the steps
 * they match. The copy is the app's own (src/lib/guide/chapters.ts — only <b> inside), so it is set as HTML.
 */
export function PictureGuide({ chapters = CHAPTERS, locale, open }: { chapters?: GuideChapter[]; locale: Locale; open?: boolean }) {
  return (
    <Card className="gap-0 divide-y py-0">
      {chapters.map((c) => (
        <details key={c.image} className="group" open={open || undefined}>
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
            <span className="flex-1">{pick(c.title, locale)}</span>
            <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="space-y-4 px-4 pb-5">
            <p className="text-sm text-muted-foreground">{pick(c.lead, locale)}</p>
            <figure className="relative mx-auto w-full max-w-[260px] overflow-hidden rounded-[22px] border-[5px] border-neutral-900 bg-white shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 359×777 screenshot; the pins sit on it in % */}
              <img src={c.image} alt={pick(c.alt, locale)} width={359} height={777} loading="lazy" className="block h-auto w-full" />
              {c.steps.map((s, i) =>
                s.pin ? (
                  <span
                    key={i}
                    aria-hidden
                    className="absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white shadow-[0_0_0_2px_#fff,0_2px_6px_rgba(0,0,0,.35)]"
                    style={{ left: `${s.pin.x}%`, top: `${s.pin.y}%` }}
                  >
                    {i + 1}
                  </span>
                ) : null,
              )}
            </figure>
            <ol className="space-y-3">
              {c.steps.map((s, i) => (
                <li key={i} className="flex gap-3 text-sm leading-relaxed">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white">{i + 1}</span>
                  <span className="[&_b]:font-semibold [&_b]:text-foreground" dangerouslySetInnerHTML={{ __html: pick(s.text, locale) }} />
                </li>
              ))}
            </ol>
            {c.tip && (
              <p className="flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-900 dark:text-amber-200">
                <LightbulbIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{pick(c.tip, locale)}</span>
              </p>
            )}
          </div>
        </details>
      ))}
    </Card>
  )
}
