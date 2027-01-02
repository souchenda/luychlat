"use client"

import { Loader2Icon } from "lucide-react"
import dynamic from "next/dynamic"
import { usePathname, useRouter } from "next/navigation"
import { useEffect } from "react"

import { BillingSync } from "@/components/billing/billing-sync"
import { WorkspaceLockedBanner } from "@/components/billing/business-trial"
import { ExchangeRateSync } from "@/lib/exchange-rate"
import { BankNoticesSync } from "@/components/bank-notices/bank-notices-sync"
import { PendingReferralRedeemer } from "@/components/billing/referral"
import { DesktopSidebar, MobileNavTrigger } from "@/components/layout/app-nav"
import { DormantGate } from "@/components/layout/dormant-gate"
import { FeatureGate } from "@/components/layout/feature-gate"
import { BottomNav } from "@/components/layout/bottom-nav"
import { FestiveBadge, FestiveSplash } from "@/components/culture/festive-greeting"
import { HashScroller } from "@/components/layout/hash-scroller"
import { PrayerAlertScheduler } from "@/components/islamic/prayer-alerts"
import { StaleBuildReload } from "@/components/common/stale-build-reload"
import { AppNoticeBanner } from "@/components/common/app-notice-banner"
import { ClientReport } from "@/components/common/client-diagnostics"
import { CounterModeKeeper } from "@/components/payments/counter-mode"
import { AppUpdatePrompt } from "@/components/layout/app-update"
import { InstallBanner } from "@/components/layout/install-banner"
import { FlipToHideListener } from "@/components/privacy/flip-to-hide"
import { PaymentChimeListener } from "@/components/payments/payment-chime-listener"
import { NewMemberVoice } from "@/components/admin/new-member-voice"
import { SoundboxPrayerQuietWriter } from "@/components/islamic/soundbox-prayer-quiet"
import { WebVitalsReporter } from "@/components/common/web-vitals-reporter"
import { AppLock } from "@/components/lock/app-lock"
import { MfaGate } from "@/components/security/mfa-gate"
import { StepUpDialog } from "@/components/security/step-up"
import { useHydrated } from "@/hooks/use-hydrated"
import { PendingInviteRedirect } from "@/components/family/pending-invite"
import { RealtimeSync } from "@/components/family/realtime-sync"
import { NotificationBell } from "@/components/notifications/notification-bell"
import { TestPlanBanner } from "@/components/admin/test-plan"
import { LanguageToggle } from "@/components/layout/language-toggle"
import { AdminModeToggle } from "@/components/islamic/islamic-mode"
import { WorkspaceFlip } from "@/components/workspace/workspace-switcher"
import { useActiveWorkspace } from "@/lib/data/hooks"
import { cn } from "@/lib/utils"
import { useLockStore } from "@/stores/lock-store"
import { usePrefsStore } from "@/stores/prefs-store"
import { useSessionStore } from "@/stores/session-store"

// Closed until used (performance audit, 31/12/2026): out of every page's first bundle, loaded once the page has drawn.
const UpgradeSheet = dynamic(() => import("@/components/billing/upgrade-sheet").then((m) => m.UpgradeSheet), { ssr: false })
const WelcomeGuide = dynamic(() => import("@/components/onboarding/welcome-guide").then((m) => m.WelcomeGuide), { ssr: false })
const AudioMiniPlayer = dynamic(() => import("@/components/islamic/audio-player").then((m) => m.AudioMiniPlayer), { ssr: false })
const HelplineChat = dynamic(() => import("@/components/helpline/helpline-chat").then((m) => m.HelplineChat), { ssr: false })
const GuestImportPrompt = dynamic(() => import("@/components/settings/guest-import").then((m) => m.GuestImportPrompt), { ssr: false })

/**
 * Client-side gate: signed-in users only. This only controls what the UI
 * shows; data is protected by Supabase RLS, not by this gate.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const hydrated = useHydrated()
  const { user, authReady } = useSessionStore()
  const isLocked = useLockStore((s) => s.isLocked && Boolean(s.pinHash))
  const activeWorkspace = usePrefsStore((s) => s.activeWorkspace)
  const { workspace } = useActiveWorkspace()
  // An account is required for every screen (Guest Mode was retired).
  const allowed = Boolean(user)
  // Sub-pages with their own "←" header don't need the workspace bar on top.
  const pathname = usePathname()
  const bare = pathname === "/profile"

  useEffect(() => {
    if (hydrated && authReady && !allowed) router.replace("/login")
  }, [hydrated, authReady, allowed, router])

  if (!hydrated || !allowed) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  // While locked, keep pages mounted (drafts survive) but out of view and the accessibility tree.
  // 2FA accounts enter their code before anything (including data) loads.
  return (
    <MfaGate>
      <AppLock />
      <StepUpDialog />
      <PrayerAlertScheduler />
      <PaymentChimeListener />
      <CounterModeKeeper />
      <NewMemberVoice />
      <AppUpdatePrompt />
      {/* «ដំឡើងអេប លុយឆ្លាត» with one tap, in a browser only (founder, 3/11/2026). */}
      <InstallBanner />
      {/* The helpline: approved answers at once, the team for the rest (founder, 4/11/2026). */}
      <HelplineChat />
      <StaleBuildReload />
      <ClientReport />
      <FlipToHideListener />
      <RealtimeSync />
      <PendingInviteRedirect />
      {/* The SoundBox's quiet spans after each Adhan, for this device (Task #506). */}
      <SoundboxPrayerQuietWriter />
      {/* The app's real speed on members' phones, for Admin › Super (founder, 14/11/2026). */}
      <WebVitalsReporter />
      <GuestImportPrompt />
      <BillingSync />
      <ExchangeRateSync />
      {/* The bank apps' notices on this Android phone, recorded (founder, 9/11/2026). */}
      <BankNoticesSync />
      <PendingReferralRedeemer />
      <UpgradeSheet />
      {/* Khmer New Year, Pchum Ben, Water Festival: the greeting once a day. */}
      <FestiveSplash />
      <div hidden={isLocked} inert={isLocked} className="md:pl-68 print:pl-0">
        {/* Admins testing their account as another plan can't miss it. */}
        <TestPlanBanner />
        <DesktopSidebar />
        <HashScroller />
        {/* Phones: full screen. Tablets and computers: the whole width beside the sidebar (founder, 2/1/2027 — see .app-frame). */}
        <div className="app-frame">
          <header className={cn("sticky top-0 z-30 border-b print:hidden bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur", bare && "hidden")}>
            <div className={cn("mx-auto flex w-full max-w-md md:max-w-2xl items-center gap-1 px-4 py-2.5 md:px-6", pathname === "/home" ? "lg:max-w-5xl" : "lg:max-w-3xl")}>
              <MobileNavTrigger />
              {/* Only the current workspace; one tap flips (or opens the switcher with 3+). */}
              {/* Tablets and computers: the sidebar's switcher is the one (founder, 2/1/2027 — not twice on one screen). */}
              <div className="flex min-w-0 flex-1 justify-center md:invisible">
                <WorkspaceFlip />
              </div>
              {/* Settings, Islamic tools and the rest live in the ☰ menu / sidebar. */}
              {/* Admin only: one tap between the general and the Islamic experience (founder, 19/10/2026). */}
              <AdminModeToggle />
              <LanguageToggle compact />
              <NotificationBell />
            </div>
            <FestiveBadge />
          </header>
          {/* Re-keyed on switch so the new workspace's content fades in. */}
          <main
            key={workspace?.id ?? activeWorkspace}
            className={cn(
              "mx-auto min-h-dvh w-full max-w-md md:max-w-2xl px-4 pt-5 pb-24 md:px-6 md:pb-10 print:max-w-none print:p-0 animate-in fade-in-0 slide-in-from-bottom-1 duration-300",
              bare && "pt-[calc(env(safe-area-inset-top)+0.75rem)]",
              // Home in two columns on a computer (founder, 2/1/2027): wider, each column about a phone wide.
              pathname === "/home" ? "lg:max-w-5xl" : "lg:max-w-3xl",
            )}
          >
            {/* The incident kit: a prepared notice when something is wrong (founder, 28/10/2026). */}
            <AppNoticeBanner />
            <WorkspaceLockedBanner workspace={workspace} />
            <DormantGate>
              <FeatureGate>{children}</FeatureGate>
            </DormantGate>
            <WelcomeGuide />
          </main>
        </div>
        <AudioMiniPlayer />
        <BottomNav />
      </div>
    </MfaGate>
  )
}
