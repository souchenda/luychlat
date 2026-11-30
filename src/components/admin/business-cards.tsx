"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CrownIcon, Loader2Icon, QrCodeIcon, UploadIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { rpc, Section } from "@/components/admin/ui"
import type { PaymentInstructions } from "@/components/billing/upgrade-sheet"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { useT } from "@/lib/i18n/use-t"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { decodeOriented } from "@/lib/image"

// Super Admin: the payment details shown in the upgrade sheet (moved from /admin).

type Instructions = PaymentInstructions

const QR_BUCKET = "payment-qr"
const MAX_QR_BYTES = 2 * 1024 * 1024

/** Big screenshots are scaled down (PNG keeps the QR sharp); small ones upload as they are. */
async function prepareQrImage(file: File): Promise<Blob> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("type")
  const bitmap = await decodeOriented(file)
  const longest = Math.max(bitmap.width, bitmap.height)
  if (longest <= 1600 && file.size <= MAX_QR_BYTES) return file
  const scale = Math.min(1, 1600 / longest)
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext("2d")!
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
  if (!blob || blob.size > MAX_QR_BYTES) throw new Error("size")
  return blob
}

export function PaymentInstructionsForm() {
  const t = useT()
  const queryClient = useQueryClient()
  const { data } = useQuery({
    queryKey: ["payment-instructions"],
    queryFn: async () => {
      const { data } = await getSupabaseBrowserClient()!.from("app_settings").select("value").eq("key", "payment_instructions").maybeSingle()
      return (data?.value ?? {}) as Instructions
    },
  })
  const [form, setForm] = useState<Instructions>({})
  useEffect(() => {
    if (data) setForm(data)
  }, [data])

  const save = useMutation({
    mutationFn: () => rpc("admin_set_payment_instructions", { p_value: form }),
    onSuccess: () => {
      toast.success(t("admin.saved"))
      void queryClient.invalidateQueries({ queryKey: ["payment-instructions"] })
    },
    onError: () => toast.error(t("common.error")),
  })
  const field = (key: Exclude<keyof Instructions, "public_page">) => ({
    value: form[key] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [key]: e.target.value })),
  })

  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : ""
  const qr = form.khqr_image_url?.trim() ?? ""
  // The app's security policy only shows images from this site or our Supabase.
  const qrAllowed = !qr || (qr.startsWith("https://") && (qr.startsWith(`${supabaseOrigin}/`) || (typeof window !== "undefined" && qr.startsWith(`${window.location.origin}/`))))

  const upload = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    try {
      const blob = await prepareQrImage(file)
      const ext = blob.type === "image/jpeg" ? "jpg" : blob.type === "image/webp" ? "webp" : "png"
      const path = `khqr-${Date.now()}.${ext}`
      const supabase = getSupabaseBrowserClient()!
      const { error } = await supabase.storage.from(QR_BUCKET).upload(path, blob, { contentType: blob.type || "image/png", cacheControl: "31536000", upsert: false })
      if (error) throw error
      const url = supabase.storage.from(QR_BUCKET).getPublicUrl(path).data.publicUrl
      setForm((f) => ({ ...f, khqr_image_url: url }))
      toast.success(t("admin.qrUploaded"))
    } catch (error) {
      toast.error(/type|size/.test(String((error as Error).message)) ? t("admin.qrInvalid") : t("common.error"))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  return (
    <Section title={t("admin.paymentInstructions")} icon={<CrownIcon />}>
      <Card className="px-4 py-4">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          {/* Static KHQR image */}
          <div className="space-y-2">
            <Label>{t("admin.qrImage")}</Label>
            <div className="flex items-start gap-3">
              <div className="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-white">
                {qr && qrAllowed ? (
                  // eslint-disable-next-line @next/next/no-img-element -- admin-uploaded image on Supabase Storage
                  <img src={qr} alt="KHQR" className="size-full object-contain" />
                ) : (
                  <QrCodeIcon className="size-8 text-neutral-300" aria-hidden />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} aria-label={t("admin.qrUpload")} />
                <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  {uploading ? <Loader2Icon className="animate-spin" /> : <UploadIcon />}
                  {t("admin.qrUpload")}
                </Button>
                {qr && (
                  <Button type="button" variant="ghost" size="sm" className="w-full text-destructive" onClick={() => setForm((f) => ({ ...f, khqr_image_url: "" }))}>
                    {t("admin.qrRemove")}
                  </Button>
                )}
                <p className="text-[11px] text-muted-foreground">{t("admin.qrHint")}</p>
              </div>
            </div>
            <Input placeholder="https://…/payment-qr/khqr.png" inputMode="url" maxLength={500} aria-label={t("admin.qrUrl")} {...field("khqr_image_url")} />
            {!qrAllowed && <p className="text-xs text-[#F43F5E]">{t("admin.qrUrlBlocked")}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pi-bank">{t("admin.bank")}</Label>
            <Input id="pi-bank" placeholder="ABA Bank" maxLength={80} {...field("bank")} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="pi-name">{t("admin.accountName")}</Label>
              <Input id="pi-name" maxLength={80} {...field("account_name")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pi-number">{t("admin.accountNumber")}</Label>
              <Input id="pi-number" inputMode="numeric" maxLength={40} className="font-mono" {...field("account_number")} />
            </div>
          </div>
          {/* luychlat.com/pay (founder, 30/11/2026): off until the business KHQR is in — the QR, name and bank only. */}
          <div className="flex items-start justify-between gap-3 rounded-xl border px-3 py-2.5">
            <div className="min-w-0 space-y-0.5">
              <Label htmlFor="pi-public">{t("admin.qrPublic")}</Label>
              <p className="text-[11px] text-muted-foreground">{t("admin.qrPublicHint")}</p>
            </div>
            <Switch id="pi-public" checked={form.public_page === true} disabled={!qr} onCheckedChange={(v) => setForm((f) => ({ ...f, public_page: v }))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pi-km">{t("admin.noteKm")}</Label>
            <Textarea id="pi-km" rows={2} maxLength={500} {...field("note_km")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pi-en">{t("admin.noteEn")}</Label>
            <Textarea id="pi-en" rows={2} maxLength={500} {...field("note_en")} />
          </div>
          <Button type="submit" className="w-full" disabled={save.isPending || uploading || !qrAllowed}>
            {t("common.save")}
          </Button>
        </form>
      </Card>
    </Section>
  )
}

