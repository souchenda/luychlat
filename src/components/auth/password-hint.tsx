"use client"

import { CheckIcon } from "lucide-react"

import { useT } from "@/lib/i18n/use-t"
import { cn } from "@/lib/utils"

/**
 * Passwords: any characters, at least 6 (Supabase's default minimum). No
 * strength meter or character-class rules: friction costs more sign-ups than
 * it saves, and the PIN lock protects the app on the device.
 */
export const MIN_PASSWORD = 6
/** A password set through «ភ្លេចពាក្យសម្ងាត់»: 8 (security audit, 30/12/2026 — the database's reset_set_password agrees). */
export const RESET_MIN_PASSWORD = 8

/** A quiet "at least 6 characters" line that turns green once met. */
export function PasswordHint({ password, min = MIN_PASSWORD }: { password: string; min?: number }) {
  const t = useT()
  const ok = password.length >= min
  return (
    <p className={cn("flex items-center gap-1.5 text-xs", ok ? "text-[#10B981]" : "text-muted-foreground")} aria-live="polite">
      {ok && <CheckIcon className="size-3.5" aria-hidden />}
      {t("pw.tooShort", { min })}
    </p>
  )
}
