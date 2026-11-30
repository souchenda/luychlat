import assert from "node:assert/strict"
import { test } from "node:test"

import { dataUrl, MAX_QR_BYTES, publicPayOf } from "./public-pay"

const SB = "https://abc.supabase.co"
const QR = `${SB}/storage/v1/object/public/payment-qr/khqr-1.png`

test("luychlat.com/pay shows nothing until the super admin ticked it (the function returns null)", () => {
  assert.equal(publicPayOf(null, SB), null)
  assert.equal(publicPayOf("x", SB), null)
})

test("only a QR from our own payment-qr bucket; the name and bank, never the account number", () => {
  const p = publicPayOf({ url: QR, name: "APP LUY CHLAT", bank: "ABA", account_number: "000111222" }, SB)
  assert.deepEqual(p, { url: QR, name: "APP LUY CHLAT", bank: "ABA" })
  assert.equal(publicPayOf({ url: "https://evil.example/payment-qr/a.png" }, SB), null)
  assert.equal(publicPayOf({ url: `${SB}/storage/v1/object/public/avatars/a.png` }, SB), null)
  assert.equal(publicPayOf({ url: `${QR}" onerror="x` }, SB), null)
  assert.equal(publicPayOf({ url: QR }, "not a url"), null)
})

test("the image as a data: URL — png / jpeg / webp up to 2 MB only", () => {
  assert.equal(dataUrl("image/png", new Uint8Array([1, 2, 3])), "data:image/png;base64,AQID")
  assert.equal(dataUrl("image/jpeg; charset=binary", new Uint8Array([1])), "data:image/jpeg;base64,AQ==")
  assert.equal(dataUrl("text/html", new Uint8Array([1])), null)
  assert.equal(dataUrl("image/svg+xml", new Uint8Array([1])), null)
  assert.equal(dataUrl("image/png", new Uint8Array(0)), null)
  assert.equal(dataUrl("image/png", new Uint8Array(MAX_QR_BYTES + 1)), null)
})
