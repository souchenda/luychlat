"use client"

import { BellRingIcon, SunIcon, XIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { SettingsRow } from "@/components/settings/settings-ui"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { useT } from "@/lib/i18n/use-t"
import { disablePush, enablePush, pushState, type PushState } from "@/lib/push"

function usePushState() {
  const [state, setState] = useState<PushState | null>(null)
  useEffect(() => {
    let alive = true
    void pushState().then((s) => alive && setState(s))
    return () => {
      alive = false
    }
  }, [])
  return [state, setState] as const
}

async function turnOn(t: ReturnType<typeof useT>): Promise<PushState> {
  try {
    const s = await enablePush()
    if (s === "on") toast.success(t("push.enabled"))
    else if (s === "denied") toast.error(t("push.denied"))
    return s
  } catch {
    toast.error(t("common.error"))
    return "off"
  }
}

/** Settings › 07:00 morning notification on this phone. */
export function PushSettingsRow() {
  const t = useT()
  const [state, setState] = usePushState()
  const [busy, setBusy] = useState(false)
  if (!state || state === "not_configured" || state === "unsupported") return null
  const hint = state === "ios_install" ? t("push.iosInstall") : state === "denied" ? t("push.deniedHint") : t("push.hint")
  return (
    <SettingsRow icon={<BellRingIcon />} tile="amber" title={t("push.title")} hint={hint}>
      <Switch
        checked={state === "on"}
        disabled={busy || state === "ios_install" || state === "denied"}
        aria-label={t("push.title")}
        onCheckedChange={async (on) => {
          setBusy(true)
          setState(on ? await turnOn(t) : await disablePush())
          setBusy(false)
        }}
      />
    </SettingsRow>
  )
}

const DISMISSED = "luychlat.push-prompt-dismissed"

/** Home: a one-time, dismissible invitation for phones that haven't turned notifications on. */
export function PushInviteCard() {
  const t = useT()
  const [state, setState] = usePushState()
  const [hidden, setHidden] = useState(true)
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(DISMISSED) === "1")
    } catch {
      setHidden(false)
    }
  }, [])
  if (hidden || state !== "off") return null
  const dismiss = () => {
    setHidden(true)
    try {
      localStorage.setItem(DISMISSED, "1")
    } catch {}
  }
  return (
    // One slim row (founder, 30/12/2026 — the three-line card pushed the grid off the first screen): the title, the
    // button, a 44 px close; the explanation is the title's tooltip and the button's own words.
    <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 py-1.5 pl-3 pr-1">
      <SunIcon className="size-5 shrink-0 text-amber-500" aria-hidden />
      <p className="line-clamp-2 min-w-0 flex-1 text-[13px] font-medium" title={t("push.inviteBody")}>
        {t("push.inviteTitle")}
      </p>
      <Button
        size="sm"
        className="shrink-0"
        onClick={async () => {
          const s = await turnOn(t)
          setState(s)
          if (s === "on" || s === "denied") dismiss()
        }}
      >
        {t("push.inviteButton")}
      </Button>
      <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted" aria-label={t("common.close")} onClick={dismiss}>
        <XIcon className="size-4" />
      </button>
    </div>
  )
}
