"use client"

import { BellIcon, ChevronDownIcon, GaugeIcon, LockKeyholeIcon, SmartphoneIcon, StoreIcon, Volume2Icon, CheckCircle2Icon, CoinsIcon, CompassIcon, CrownIcon, DatabaseIcon, EyeOffIcon, InfoIcon, LanguagesIcon, LifeBuoyIcon, LogOutIcon, MoonIcon, SendIcon, ShieldCheckIcon, SparklesIcon, TagsIcon, UserXIcon, UsersIcon } from "lucide-react"
import { useTheme } from "next-themes"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Segmented } from "@/components/common/segmented"
import { MosqueIcon } from "@/components/icons/mosque-icon"
import { ProfileAvatar } from "@/components/profile/profile-avatar"
import { AboutSheet, SettingsFooter } from "@/components/settings/about"
import { GuestImportRow } from "@/components/settings/guest-import"
import { useOfficialBot, useTelegramLink } from "@/components/settings/official-bot"
import { SettingsGroup, SettingsRow, StatusBadge } from "@/components/settings/settings-ui"
import { BankNoticesRow } from "@/components/bank-notices/bank-notices-row"
import { PushSettingsRow } from "@/components/notifications/push-prompt"
import { BatteryExemptionCard } from "@/components/payments/battery-exemption"
import { playPaymentChimeSound, requestPaymentChimePermission, speakPayment } from "@/components/payments/payment-chime-listener"
import { VoiceGenderPicker } from "@/components/settings/voice-gender-row"
import { GREETING_CLIPS_READY, readWelcomeVoice, writeWelcomeVoice } from "@/lib/welcome-greeting"
import { SOUND_TESTS } from "@/lib/payment-chime"
import { DEFAULT_VOICE_SPEED, readVoiceSpeed, VOICE_SPEEDS, writeVoiceSpeed, type VoiceSpeed } from "@/lib/soundbox"
import { formatMoney } from "@/lib/money"
import { askMotionOnce } from "@/components/privacy/flip-to-hide"
import { useHolyDayChimeSetting } from "@/components/dashboard/holy-day-reminder"
import { playTempleBell } from "@/lib/temple-bell-player"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { APP_VERSION } from "@/lib/app-info"
import { apkVersion, installedApkCode } from "@/lib/apk-version"
import { isNativeApp } from "@/lib/native-bridge"
import { signOutEverywhere } from "@/lib/auth/sign-out"
import { useActiveWorkspace, useProfile, useWorkspaces } from "@/lib/data/hooks"
import { useSaveExchangeRate } from "@/lib/exchange-rate"
import { useT } from "@/lib/i18n/use-t"
import { canManageIslamicMode } from "@/lib/islamic-access"
import { khmerLunarDate } from "@/lib/khmer-lunar"
import { todayDate } from "@/lib/debts"
import { latinDigits } from "@/lib/dates"
import { formatHijri, toHijri } from "@/lib/islamic"
import { useIslamicMutations, useIslamicSettings } from "@/lib/islamic-settings"
import { HAJJ_TITLE_TEXT, HAJJ_TITLES, isHajjTitle, type HajjTitle } from "@/lib/hajj-title"
import { parseAmount } from "@/lib/money"
import { usePlan } from "@/lib/plan"
import { useMarket } from "@/lib/market"
import { useLocaleStore } from "@/stores/locale-store"
import { usePrefsStore } from "@/stores/prefs-store"
import { useSessionStore } from "@/stores/session-store"
import { loginLabel } from "@/lib/auth-identifier"
import { DeleteAccountSheet } from "@/components/settings/delete-account"
import { useOnboardingStore } from "@/lib/onboarding"
import { PinSetupDialog } from "@/components/lock/pin-setup-dialog"
import { useLockStore } from "@/stores/lock-store"
import { WELCOME_VOICE_ANCHOR } from "@/lib/whats-new"
import { cn } from "@/lib/utils"

/** Today in each calendar — what the Islamic Mode switch changes in the home header (founder, 18/10/2026). */
function calendarExamples(locale: string): { lunar: string; hijri: string } {
  const l = khmerLunarDate(todayDate())
  const km = locale === "km"
  const lunar = km ? latinDigits(`${l.day}${l.phase === "kert" ? "កើត" : "រោច"} · ថ្ងៃសីល`) : `${l.day} ${l.phase === "kert" ? "waxing" : "waning"} · holy day`
  const h = toHijri(new Date())
  return { lunar, hijri: h ? formatHijri(h, km ? "km" : "en", { short: true }) : "—" }
}

/** Islamic Lifestyle & Finance Mode (off by default, 100% free); private to the user (synced, never shown to family). */
function IslamicToolsRow() {
  const t = useT()
  const locale = useLocaleStore((s) => s.locale)
  const { settings, loading } = useIslamicSettings()
  const { setEnabled } = useIslamicMutations()
  // Admin / owner only (founder, 18/10/2026): everyone else sees it locked 🔒; the database refuses the change too.
  const canManage = canManageIslamicMode(usePlan().plan)
  return (
    <>
      <SettingsRow
        icon={<MosqueIcon />}
        tile="teal"
        title={t("islamic.mode")}
        hint={canManage ? `${t("islamic.modeHint")} · ${t("islamic.modeCalendar", calendarExamples(locale))}` : t("islamic.managedByAdmin")}
      >
        <Switch
          checked={settings.enabled}
          disabled={!canManage || loading || setEnabled.isPending}
          onCheckedChange={(on) =>
            setEnabled.mutate(on, {
              onSuccess: () => toast.success(t(on ? "islamic.enabled" : "islamic.disabled")),
              onError: () => toast.error(t("common.error")),
            })
          }
          aria-label={t("islamic.mode")}
        />
      </SettingsRow>
      {settings.enabled && <SettingsRow href="/islamic" className="pl-16" title={t("islamic.open")} hint={t("islamic.openHint")} />}
      {settings.enabled && <HajjRow />}
    </>
  )
}

/**
 * «🕋 បានបំពេញកាតព្វកិច្ចហាជ្ជ» (founder, 27/10/2026 — Task #524): on → the title chosen here goes before the name in Islamic
 * Mode (Home header, welcome — lib/hajj-title.ts). No title is picked for the person: until they tap one, the name stays plain.
 */
function HajjRow() {
  const t = useT()
  const { settings } = useIslamicSettings()
  const { update } = useIslamicMutations()
  const save = (patch: { has_completed_hajj?: boolean; hajj_title?: HajjTitle | null }) =>
    update.mutate(patch, { onError: () => toast.error(t("common.error")) })
  return (
    <>
      <SettingsRow className="pl-16" title={t("islamic.hajj")} hint={t(settings.has_completed_hajj && !settings.hajj_title ? "islamic.hajjPick" : "islamic.hajjHint")}>
        <Switch
          checked={settings.has_completed_hajj}
          disabled={update.isPending}
          onCheckedChange={(on) => save({ has_completed_hajj: on })}
          aria-label={t("islamic.hajj")}
        />
      </SettingsRow>
      {settings.has_completed_hajj && (
        <SettingsRow className="pl-16" title={t("islamic.hajjTitle")}>
          <div className="w-60 shrink-0">
            <Segmented
              aria-label={t("islamic.hajjTitle")}
              value={settings.hajj_title ?? ""}
              onChange={(v) => isHajjTitle(v) && save({ hajj_title: v })}
              options={HAJJ_TITLES.map((h) => ({ value: h, label: `${HAJJ_TITLE_TEXT[h].km} (${HAJJ_TITLE_TEXT[h].en})` }))}
            />
          </div>
        </SettingsRow>
      )}
    </>
  )
}

function ExchangeRateRow() {
  const t = useT()
  const khrPerUsd = usePrefsStore((s) => s.khrPerUsd)
  const { workspace } = useActiveWorkspace()
  const saveRate = useSaveExchangeRate()
  const nbc = useMarket().data?.nbc?.usd_khr
  const [value, setValue] = useState(String(khrPerUsd))
  const parsed = parseAmount(value)
  const valid = parsed >= 1000 && parsed <= 10000
  // In someone else's family workspace the owner's saved rate applies.
  const readOnly = workspace?.type === "FAMILY" && workspace.role !== "OWNER"

  // Show the saved rate once it arrives from the database.
  useEffect(() => setValue(String(khrPerUsd)), [khrPerUsd])

  const save = () => {
    if (!valid || readOnly) return
    saveRate.mutate(Math.round(parsed), {
      onSuccess: () => toast.success(t("settings.rateSaved")),
      onError: () => toast.error(t("common.error")),
    })
  }

  return (
    <SettingsRow
      icon={<CoinsIcon />}
      tile="amber"
      title={t("settings.exchangeRate")}
      hint={
        readOnly ? (
          t("settings.exchangeRateFamily")
        ) : nbc && Math.round(nbc) !== khrPerUsd ? (
          // One tap to the National Bank of Cambodia's official rate of the day.
          <button
            type="button"
            className="font-medium text-primary underline-offset-2 hover:underline disabled:opacity-60"
            disabled={saveRate.isPending}
            onClick={() =>
              saveRate.mutate(Math.round(nbc), {
                onSuccess: () => toast.success(t("settings.useNbcDone")),
                onError: () => toast.error(t("common.error")),
              })
            }
          >
            {t("settings.useNbc", { rate: new Intl.NumberFormat("en-US").format(Math.round(nbc)) })}
          </button>
        ) : undefined
      }
    >
      <form
        className="flex shrink-0 items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <span className="text-xs text-muted-foreground">$1 =</span>
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="numeric"
          className="h-8 w-16 px-2 text-right tabular-nums"
          aria-label={t("settings.exchangeRate")}
          aria-invalid={!valid}
          disabled={readOnly}
        />
        <span className="text-xs text-muted-foreground">៛</span>
        {!readOnly && valid && Math.round(parsed) !== khrPerUsd && (
          <Button type="submit" size="sm" disabled={saveRate.isPending}>
            {t("common.save")}
          </Button>
        )}
      </form>
    </SettingsRow>
  )
}

/**
 * The SoundBox rows folded behind one row (founder, 30/12/2026 — six shop rows in a household's Settings): shown only to
 * a member of a Business workspace, open by itself while the Business workspace is the active one.
 */
function SoundBoxFold({ children }: { children: React.ReactNode }) {
  const t = useT()
  const business = (useWorkspaces().data ?? []).some((w) => w.type === "BUSINESS")
  const activeBusiness = useActiveWorkspace().workspace?.type === "BUSINESS"
  const [open, setOpen] = useState<boolean | null>(null)
  if (!business) return null
  const shown = open ?? activeBusiness
  return (
    <>
      <SettingsRow
        icon={<StoreIcon />}
        tile="emerald"
        title={t("settings.soundboxGroup")}
        hint={shown ? undefined : t("settings.soundboxGroupHint")}
        onClick={() => setOpen(!shown)}
        chevron={false}
      >
        <ChevronDownIcon className={`size-4 shrink-0 text-muted-foreground/70 transition-transform ${shown ? "rotate-180" : ""}`} aria-hidden />
      </SettingsRow>
      {shown && children}
    </>
  )
}

/**
 * 💰 «សំឡេងពេលទទួលបានប្រាក់»: the payment chime on this phone (founder, 21/10/2026 — components/payments/payment-chime-
 * listener.tsx). Only for someone in a Business workspace (KHQR sales ring there). Turning it on asks the Android app's
 * notification permission and plays the chime once.
 */
function PaymentChimeRow() {
  const t = useT()
  const business = (useWorkspaces().data ?? []).some((w) => w.type === "BUSINESS")
  const on = usePrefsStore((s) => s.paymentChime)
  const set = usePrefsStore((s) => s.setPaymentChime)
  if (!business) return null
  return (
    <SettingsRow icon={<CoinsIcon />} tile="emerald" title={t("settings.paymentChime")} hint={t("settings.paymentChimeHint")}>
      <Switch
        checked={on}
        aria-label={t("settings.paymentChime")}
        onCheckedChange={(v) => {
          set(v)
          if (!v) return
          playPaymentChimeSound()
          void requestPaymentChimePermission().then((ok) => {
            if (!ok) toast.error(t("settings.paymentChimeDenied"))
          })
        }}
      />
    </SettingsRow>
  )
}

/**
 * 🏪 «មុខងារ Soundbox លើតុគិតលុយ» (Task #442): this phone as the shop's counter soundbox — the screen kept on in the app,
 * the chime and the spoken amount on (components/payments/counter-mode.tsx). Business workspaces only.
 */
function CounterModeRow() {
  const t = useT()
  const business = (useWorkspaces().data ?? []).some((w) => w.type === "BUSINESS")
  const on = usePrefsStore((s) => s.counterMode)
  const set = usePrefsStore((s) => s.setCounterMode)
  if (!business) return null
  return (
    <SettingsRow icon={<StoreIcon />} tile="emerald" title={t("settings.counterMode")} hint={t("settings.counterModeHint")}>
      <Switch
        checked={on}
        aria-label={t("settings.counterMode")}
        onCheckedChange={(v) => {
          set(v)
          if (!v) return
          // A tap: the browser now allows sound — the chime once, so the cashier hears it is ready.
          playPaymentChimeSound()
          void requestPaymentChimePermission()
        }}
      />
    </SettingsRow>
  )
}

/**
 * 🔊 Sound test (Task #463): the chime and the Khmer amount, one tap — the counter staff hear the volume and the voice.
 * Business owners only, with the counter mode.
 */
/** The counter phone's battery exemption (Task #473): only while the counter mode is on, in the Android app. */
function CounterBatteryRow() {
  const on = usePrefsStore((s) => s.counterMode)
  const business = (useWorkspaces().data ?? []).some((w) => w.type === "BUSINESS")
  if (!on || !business) return null
  return (
    <div className="px-4 py-2">
      <BatteryExemptionCard />
    </div>
  )
}

/** «ល្បឿនសំឡេង» (Task #465): ធម្មតា 1.0x · ស្វាហាប់ 1.2x (the default) · លឿន 1.3x — the test buttons below use it at once. */
function VoiceSpeedRow() {
  const t = useT()
  const business = (useWorkspaces().data ?? []).some((w) => w.type === "BUSINESS")
  const [speed, setSpeed] = useState<VoiceSpeed>(DEFAULT_VOICE_SPEED)
  useEffect(() => setSpeed(readVoiceSpeed(localStorage)), [])
  if (!business) return null
  return (
    <SettingsRow icon={<GaugeIcon />} tile="emerald" title={t("settings.voiceSpeed")}>
      <div className="w-60 shrink-0">
        <Segmented
          aria-label={t("settings.voiceSpeed")}
          value={String(speed)}
          onChange={(v) => {
            const next = VOICE_SPEEDS.find((s) => String(s) === v) ?? DEFAULT_VOICE_SPEED
            setSpeed(next)
            writeVoiceSpeed(localStorage, next)
          }}
          options={[
            { value: "1", label: t("settings.voiceSpeedNormal") },
            { value: "1.2", label: t("settings.voiceSpeedLively") },
            { value: "1.3", label: t("settings.voiceSpeedFast") },
          ]}
        />
      </div>
    </SettingsRow>
  )
}

/** «សំឡេងអ្នកនិយាយ» (Task #509): 👩 / 👨 with a preview each (components/settings/voice-gender-row.tsx) — Business, like the speed. */
function VoiceGenderRow() {
  const business = (useWorkspaces().data ?? []).some((w) => w.type === "BUSINESS")
  return business ? <VoiceGenderPicker /> : null
}

/**
 * «🔊 សំឡេងស្វាគមន៍ពេលបើកអេប» (founder, 26/10/2026 — Task #518): on unless switched off (27/10), this phone only; never on Silent /
 * Vibrate. Until the greeting is recorded (GREETING_CLIPS_READY) the switch is kept and the row says it shows as text.
 */
function WelcomeVoiceRow() {
  const t = useT()
  const [on, setOn] = useState(true)
  useEffect(() => setOn(readWelcomeVoice(localStorage)), [])
  // Task #528: opened from «✨ មុខងារថ្មី» › «សាកល្បងឥឡូវ» (/settings#welcome-voice) — the row comes into view and pulses.
  const ref = useRef<HTMLDivElement>(null)
  const [pulse, setPulse] = useState(false)
  useEffect(() => {
    if (window.location.hash !== `#${WELCOME_VOICE_ANCHOR}`) return
    setPulse(true)
    const frame = window.requestAnimationFrame(() => ref.current?.scrollIntoView({ block: "center", behavior: "smooth" }))
    const done = window.setTimeout(() => setPulse(false), 2_400)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(done)
    }
  }, [])
  return (
    <div ref={ref} id={WELCOME_VOICE_ANCHOR} className={cn("scroll-mt-24 rounded-2xl transition-shadow", pulse && "animate-pulse ring-2 ring-emerald-500")}>
    <SettingsRow icon={<Volume2Icon />} tile="emerald" title={t("settings.welcomeVoice")} hint={t(on && !GREETING_CLIPS_READY ? "settings.welcomeVoicePending" : "settings.welcomeVoiceHint")}>
      <Switch
        checked={on}
        aria-label={t("settings.welcomeVoice")}
        onCheckedChange={(v) => {
          setOn(v)
          writeWelcomeVoice(localStorage, v)
        }}
      />
    </SettingsRow>
    </div>
  )
}

function SoundTestRow() {
  const t = useT()
  const business = (useWorkspaces().data ?? []).some((w) => w.type === "BUSINESS")
  if (!business) return null
  return (
    <SettingsRow icon={<Volume2Icon />} tile="emerald" title={t("settings.soundTest")} hint={t("settings.soundTestHint")}>
      <div className="flex flex-col gap-1.5">
        {SOUND_TESTS.map((s) => (
          <Button key={s.currency} type="button" size="sm" variant="outline" className="h-9 gap-1.5 rounded-xl" onClick={() => playPaymentChimeSound(() => speakPayment(s))}>
            <Volume2Icon className="size-4" aria-hidden />
            {formatMoney(s.amount, s.currency)}
          </Button>
        ))}
      </div>
    </SettingsRow>
  )
}

/**
 * 🔐 «ចាក់សោរសមតុល្យដោយលេខកូដ 6 ខ្ទង់» (Task #477): revealing the balances asks for the App Lock PIN. Turning it on
 * without a PIN first sets one (enter 6 digits → confirm); «ប្តូរលេខកូដ» changes it. One PIN for the app and the balances.
 */
function BalancePinRow() {
  const t = useT()
  const on = usePrefsStore((s) => s.balancePinLock)
  const set = usePrefsStore((s) => s.setBalancePinLock)
  const hasPin = useLockStore((s) => Boolean(s.pinHash))
  const [setup, setSetup] = useState<"enable" | "change" | null>(null)
  return (
    <>
      <SettingsRow icon={<LockKeyholeIcon />} tile="emerald" title={t("balancePin.toggle")} hint={t("balancePin.hint")}>
        <Switch
          checked={on && hasPin}
          aria-label={t("balancePin.toggle")}
          onCheckedChange={(v) => {
            if (v && !hasPin) return setSetup("enable")
            set(v)
            if (v) usePrefsStore.getState().setHideBalances(true)
          }}
        />
      </SettingsRow>
      {on && hasPin && (
        <div className="flex justify-end px-4 pb-2">
          <Button type="button" size="sm" variant="outline" className="h-9 rounded-xl" onClick={() => setSetup("change")}>
            {t(hasPin ? "balancePin.change" : "balancePin.set")}
          </Button>
        </div>
      )}
      <PinSetupDialog
        open={setup !== null}
        onOpenChange={(open) => !open && setSetup(null)}
        onSaved={() => {
          if (setup === "enable") {
            set(true)
            usePrefsStore.getState().setHideBalances(true)
          }
          setSetup(null)
        }}
      />
    </>
  )
}

/** 📱 «ផ្កាប់ទូរសព្ទដើម្បីលាក់សមតុល្យ» (Task #461): face down → the balances masked. On by default; turning it on asks iOS. */
function FlipToHideRow() {
  const t = useT()
  const on = usePrefsStore((s) => s.flipToHide)
  const set = usePrefsStore((s) => s.setFlipToHide)
  return (
    <SettingsRow icon={<SmartphoneIcon />} tile="slate" title={t("settings.flipToHide")} hint={t("settings.flipToHideHint")}>
      <Switch
        checked={on}
        aria-label={t("settings.flipToHide")}
        onCheckedChange={(v) => {
          set(v)
          if (v) askMotionOnce()
        }}
      />
    </SettingsRow>
  )
}

/** 🪷 «សំឡេងរំលឹកថ្ងៃសីល»: the bell with Home's holy-day reminder (turning it on plays it once). Not with Islamic Mode. */
function HolyDayChimeRow() {
  const t = useT()
  const { visible, on, set } = useHolyDayChimeSetting()
  if (!visible) return null
  return (
    <SettingsRow icon={<BellIcon />} tile="amber" title={t("settings.holyDayChime")} hint={t("settings.holyDayChimeHint")}>
      <Switch
        checked={on}
        aria-label={t("settings.holyDayChime")}
        onCheckedChange={(v) => {
          set(v)
          if (v) playTempleBell()
        }}
      />
    </SettingsRow>
  )
}

export default function SettingsPage() {
  const t = useT()
  const router = useRouter()
  const { resolvedTheme, setTheme } = useTheme()
  const { locale, setLocale } = useLocaleStore()
  const user = useSessionStore((s) => s.user)
  const profile = useProfile().data
  const { plan, isPro } = usePlan()
  const hideBalances = usePrefsStore((s) => s.hideBalances)
  const toggleHideBalances = usePrefsStore((s) => s.toggleHideBalances)
  const bot = useOfficialBot()
  const telegram = useTelegramLink()
  const [aboutOpen, setAboutOpen] = useState(false)
  // The Android app's own version (Task #468): «ជំនាន់ v1.5 (Build 6)»; nothing in a browser.
  const [apkLabel, setApkLabel] = useState<string | null>(null)
  useEffect(() => {
    const v = apkVersion(installedApkCode(navigator.userAgent, isNativeApp()))
    if (v.kind === "old") setApkLabel(t("settings.apkOld"))
    if (v.kind === "known") setApkLabel(v.version ? t("settings.apkVersion", { version: v.version, code: v.code }) : t("settings.apkBuild", { code: v.code }))
  }, [t])
  const [deleteOpen, setDeleteOpen] = useState(false)
  // next-themes only knows the theme after mounting.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const name = profile?.display_name?.trim() || loginLabel(user?.email).split("@")[0] || t("app.name")
  const contact = loginLabel(user?.email) || (user?.phone ? `+${user.phone}` : "")

  const signOut = async () => {
    if (!window.confirm(t("settings.signOutConfirm"))) return
    await signOutEverywhere()
    router.replace("/login")
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("settings.title")}</h1>

      <SettingsGroup title={t("settings.account")}>
        <SettingsRow
          href="/profile"
          className="py-3"
          icon={undefined}
          title={<span className="block truncate text-base font-semibold">{name}</span>}
          hint={<span className="block truncate">{contact}</span>}
        >
          <ProfileAvatar path={profile?.avatar_path} name={name} className="order-first size-12" />
        </SettingsRow>
        <SettingsRow href="/settings/security" icon={<ShieldCheckIcon />} tile="emerald" title={t("settings.security")} hint={t("settings.securityHint")} />
        <GuestImportRow />
      </SettingsGroup>

      <SettingsGroup title={t("settings.group.prefs")}>
        <SettingsRow
          icon={<MoonIcon />}
          tile="indigo"
          title={t("settings.darkMode")}
        >
          <Switch
            checked={mounted && resolvedTheme === "dark"}
            onCheckedChange={(dark) => setTheme(dark ? "dark" : "light")}
            aria-label={t("settings.darkMode")}
          />
        </SettingsRow>
        <SettingsRow icon={<EyeOffIcon />} tile="slate" title={t("settings.hideBalances")} hint={t("settings.hideBalancesHint")}>
          <Switch checked={hideBalances} onCheckedChange={toggleHideBalances} aria-label={t("settings.hideBalances")} />
        </SettingsRow>
        <FlipToHideRow />
        <BalancePinRow />
        <SettingsRow icon={<LanguagesIcon />} tile="violet" title={t("settings.language")}>
          <div className="w-52 shrink-0">
            <Segmented
              aria-label={t("settings.language")}
              value={locale}
              onChange={(v) => setLocale(v)}
              options={[
                { value: "km", label: "ខ្មែរ" },
                { value: "en", label: "EN" },
                { value: "zh", label: "中文" },
              ]}
            />
          </div>
        </SettingsRow>
        <IslamicToolsRow />
        <PushSettingsRow />
        <SoundBoxFold>
          <PaymentChimeRow />
          <CounterModeRow />
          <VoiceSpeedRow />
          <VoiceGenderRow />
          <SoundTestRow />
          <CounterBatteryRow />
        </SoundBoxFold>
        <HolyDayChimeRow />
        <WelcomeVoiceRow />
        <BankNoticesRow />
        <SettingsRow href="/settings/telegram" icon={<SendIcon />} tile="sky" title={t("settings.telegramBot")}>
          {bot.data && telegram.data ? (
            <StatusBadge tone="success">
              <CheckCircle2Icon aria-hidden />
              {t("settings.telegramConnected")}
            </StatusBadge>
          ) : (
            <StatusBadge tone="info">{t("settings.telegramConnect")}</StatusBadge>
          )}
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title={t("settings.group.general")}>
        <SettingsRow href="/categories" icon={<TagsIcon />} tile="rose" title={t("settings.categories")} />
        <ExchangeRateRow />
        <SettingsRow href="/settings/family" icon={<UsersIcon />} tile="violet" title={t("family.section")} hint={t("settings.familyHint")} />
        <SettingsRow href="/settings/ai" icon={<SparklesIcon />} tile="indigo" title={t("aiSettings.title")} hint={t("settings.aiHint")} />
        <SettingsRow href="/settings/plan" icon={<CrownIcon />} tile="amber" title={t("settings.planRow")} hint={t("settings.planRowHint")}>
          {isPro ? (
            <StatusBadge tone="pro">
              <CrownIcon aria-hidden />
              {plan.tier}
            </StatusBadge>
          ) : (
            <StatusBadge>{t("plan.free")}</StatusBadge>
          )}
        </SettingsRow>
        <SettingsRow href="/settings/data" icon={<DatabaseIcon />} tile="slate" title={t("settings.dataRow")} hint={t("settings.dataRowHint")} />
      </SettingsGroup>

      <SettingsGroup title={t("settings.group.about")}>
        <SettingsRow onClick={() => useOnboardingStore.getState().show()} icon={<CompassIcon />} tile="emerald" title={t("onboarding.replay")} hint={t("onboarding.replayHint")} />
        <SettingsRow href="/support" icon={<LifeBuoyIcon />} tile="sky" title={t("support.title")} hint={t("support.settingsHint")} />
        <SettingsRow onClick={() => setAboutOpen(true)} icon={<InfoIcon />} tile="emerald" title={t("about.title")}>
          {/* The installed APK's own version in the app («ជំនាន់ v1.5 (Build 6)»), the app's version in a browser (Task #470). */}
          <StatusBadge>{apkLabel ?? `v${APP_VERSION}`}</StatusBadge>
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow
          onClick={signOut}
          chevron={false}
          icon={<LogOutIcon />}
          tile="rose"
          title={<span className="text-destructive">{t("settings.signOut")}</span>}
        />
      </SettingsGroup>

      {/* Danger zone: the account and everything in it, for good (store requirement). */}
      <SettingsGroup title={t("deleteAccount.zone")}>
        <SettingsRow
          onClick={() => setDeleteOpen(true)}
          chevron={false}
          icon={<UserXIcon />}
          tile="rose"
          title={<span className="text-destructive">{t("deleteAccount.title")}</span>}
          hint={t("deleteAccount.rowHint")}
        />
      </SettingsGroup>

      <SettingsFooter />

      <AboutSheet open={aboutOpen} onOpenChange={setAboutOpen} />
      <DeleteAccountSheet open={deleteOpen} onOpenChange={setDeleteOpen} />
    </div>
  )
}
