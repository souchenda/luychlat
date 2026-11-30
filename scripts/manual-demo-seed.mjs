// The user manual's demo account (founder, 30/11/2026 — luychlat.com/manual): «ចិន្ដា», a made-up person whose screens
// the manual photographs, so no real member's name or money ever appears in it. Everything is entered AS that person
// (a real session, RLS and every trigger as in the app) — never with the service role — so the balances, debts and
// goals come out exactly as the app would make them.
//
// Run on the Droplet (it reads /opt/luysmart/.env):
//   node scripts/manual-demo-seed.mjs          create the account (once) and its example data (only when it has none)
//   node scripts/manual-demo-seed.mjs --link   a one-time sign-in link for the screenshots (never share it)
//
// No password exists for this account; it is signed in only by the link above, made with the service key on the server.

import { readFileSync } from "node:fs"

const env = Object.fromEntries(
  readFileSync(process.env.ENV_FILE || "/opt/luysmart/.env", "utf8")
    .split("\n")
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^["']|["']$/g, "")]),
)
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY
export const DEMO_EMAIL = "manual-demo@luychlat.com"
const APP = "https://app.luychlat.com"

async function call(path, { method = "GET", body, token, key = ANON, prefer } = {}) {
  const res = await fetch(URL_ + path, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${token || key}`,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  if (!res.ok) throw new Error(`${method} ${path.split("?")[0]} → ${res.status} ${text.slice(0, 300)}`)
  return data
}
const admin = (path, opts = {}) => call(path, { ...opts, key: SERVICE })

async function findUser() {
  for (let page = 1; page < 50; page++) {
    const r = await admin(`/auth/v1/admin/users?page=${page}&per_page=200`)
    const hit = r.users.find((u) => u.email === DEMO_EMAIL)
    if (hit) return hit
    if (r.users.length < 200) return null
  }
  return null
}

async function magicLink(redirect = `${APP}/`) {
  return admin("/auth/v1/admin/generate_link", { method: "POST", body: { type: "magiclink", email: DEMO_EMAIL, redirect_to: redirect } })
}

async function session() {
  const link = await magicLink()
  const v = await call("/auth/v1/verify", { method: "POST", body: { type: "magiclink", token_hash: link.hashed_token ?? link.properties?.hashed_token } })
  return v.access_token
}

if (process.argv.includes("--link")) {
  // The app's own callback verifies the hash on the server and sets the session cookie (src/app/auth/callback/route.ts).
  const l = await magicLink()
  console.log(`${APP}/auth/callback?token_hash=${l.hashed_token ?? l.properties?.hashed_token}&type=magiclink&next=/home`)
  process.exit(0)
}

let user = await findUser()
if (!user) {
  user = await admin("/auth/v1/admin/users", {
    method: "POST",
    body: { email: DEMO_EMAIL, email_confirm: true, user_metadata: { full_name: "ចិន្ដា", manual_demo: true } },
  })
  console.log(`✓ Demo account created (${user.id})`)
} else console.log(`✓ Demo account exists (${user.id})`)

const token = await session()
const as = (path, opts = {}) => call(path, { ...opts, token })
const uid = user.id

await as(`/rest/v1/profiles?id=eq.${uid}`, { method: "PATCH", body: { display_name: "ចិន្ដា" } })
const [ws] = await as(`/rest/v1/workspaces?user_id=eq.${uid}&type=eq.PERSONAL&select=id`)
const already = await as(`/rest/v1/transactions?workspace_id=eq.${ws.id}&select=id&limit=1`)
if (already.length) {
  console.log("✓ The example data is already there — nothing added")
  process.exit(0)
}

const cats = await as(`/rest/v1/categories?workspace_id=eq.${ws.id}&select=id,preset_key,type`)
const cat = (key) => {
  const c = cats.find((x) => x.preset_key === key)
  if (!c) throw new Error(`no category ${key}`)
  return c.id
}

// Wallets: the two starter wallets become cash in riel and an ABA account in dollars; then ACLEDA and two goals.
const starters = await as(`/rest/v1/wallets_accounts?workspace_id=eq.${ws.id}&select=id,name,icon&order=sort_order`)
const cashW = starters.find((w) => w.icon === "cash") ?? starters[0]
const bankW = starters.find((w) => w.id !== cashW.id)
await as(`/rest/v1/wallets_accounts?id=eq.${cashW.id}`, { method: "PATCH", body: { name: "សាច់ប្រាក់", currency: "KHR", balance: 185000 } }).catch(async () => {
  await as(`/rest/v1/wallets_accounts?id=eq.${cashW.id}`, { method: "PATCH", body: { name: "សាច់ប្រាក់", currency: "KHR" } })
})
await as(`/rest/v1/wallets_accounts?id=eq.${bankW.id}`, { method: "PATCH", body: { name: "ABA", icon: "aba", currency: "USD" } })
const wallet = (row) => as("/rest/v1/wallets_accounts", { method: "POST", body: { workspace_id: ws.id, owner_id: uid, ...row }, prefer: "return=representation" }).then((r) => r[0])
const emergency = await wallet({ name: "មូលនិធិបន្ទាន់", icon: "goal_emergency", currency: "USD", balance: 0, goal_target: 1000, goal_date: "2027-06-30", sort_order: 10 })
const moto = await wallet({ name: "ទិញម៉ូតូថ្មី", icon: "goal_vehicle", currency: "USD", balance: 0, goal_target: 1800, goal_date: "2027-12-31", sort_order: 11 })
try {
  await wallet({ name: "ACLEDA", icon: "acleda", currency: "USD", balance: 120, sort_order: 3 })
} catch (e) {
  console.log(`! ACLEDA wallet skipped (${e.message.slice(0, 80)})`)
}

const RATE = 4100
const tx = (row) =>
  as("/rest/v1/transactions", { method: "POST", body: { workspace_id: ws.id, created_by: uid, ...row } })
const day = (d, hh = "09:00") => `2026-11-${String(d).padStart(2, "0")}T${hh}:00+07:00`

// Income first, so every transfer has money behind it.
await tx({ type: "INCOME", wallet_id: bankW.id, amount: 650, currency: "USD", category_id: cat("salary"), note: "ប្រាក់ខែខែវិច្ឆិកា", transaction_date: day(1, "08:30") })
await tx({ type: "INCOME", wallet_id: bankW.id, amount: 120, currency: "USD", category_id: cat("side_income"), note: "លក់នំតាមអនឡាញ", transaction_date: day(14, "19:10") })
await tx({ type: "INCOME", wallet_id: cashW.id, amount: 100000, currency: "KHR", category_id: cat("gift_received"), note: "ម្ដាយឲ្យ", transaction_date: day(22, "17:00") })

// Transfers: cash from ABA, and the two goals.
await tx({ type: "TRANSFER", wallet_id: bankW.id, to_wallet_id: cashW.id, amount: 100, to_amount: 410000, currency: "USD", exchange_rate: RATE, note: "ដកលុយពី ATM", transaction_date: day(2, "12:00") })
await tx({ type: "TRANSFER", wallet_id: bankW.id, to_wallet_id: emergency.id, amount: 100, to_amount: 100, currency: "USD", note: "សន្សំប្រចាំខែ", transaction_date: day(2, "12:05") })
await tx({ type: "TRANSFER", wallet_id: bankW.id, to_wallet_id: moto.id, amount: 50, to_amount: 50, currency: "USD", note: "សន្សំទិញម៉ូតូ", transaction_date: day(2, "12:06") })

// Everyday spending.
const spend = [
  [bankW, 150, "USD", "housing", "ថ្លៃជួលផ្ទះ", 3, "10:00"],
  [cashW, 15000, "KHR", "food", "បាយថ្ងៃត្រង់", 4, "12:15"],
  [cashW, 20000, "KHR", "transport", "សាំងម៉ូតូ", 5, "07:40"],
  [bankW, 5, "USD", "phone", "កាតទូរសព្ទ", 6, "18:20"],
  [cashW, 9000, "KHR", "food", "កាហ្វេទឹកដោះគោ", 8, "07:30"],
  [bankW, 60, "USD", "education", "ថ្លៃសាលាកូន", 10, "08:00"],
  [cashW, 42000, "KHR", "food", "ផ្សារព្រឹក", 12, "06:50"],
  [bankW, 18, "USD", "health", "ថ្នាំគ្រុនក្ដៅ", 15, "20:00"],
  [cashW, 20000, "KHR", "transport", "សាំងម៉ូតូ", 18, "07:45"],
  [bankW, 35, "USD", "shopping", "អាវកូន", 20, "16:30"],
  [cashW, 16000, "KHR", "food", "បាយថ្ងៃត្រង់", 24, "12:10"],
  [cashW, 50000, "KHR", "family", "ជួយបុណ្យខួបជីដូន", 26, "09:30"],
  [bankW, 12, "USD", "entertainment", "កុនជាមួយគ្រួសារ", 28, "19:30"],
  [cashW, 38000, "KHR", "food", "ផ្សារព្រឹក", 29, "06:45"],
  [cashW, 12000, "KHR", "food", "នំបញ្ចុក", 30, "07:15"],
]
for (const [w, amount, currency, key, note, d, hh] of spend)
  await tx({ type: "EXPENSE", wallet_id: w.id, amount, currency, category_id: cat(key), note, transaction_date: day(d, hh) })

// A loan from a bank (record only) and money lent to a relative.
await as("/rest/v1/debts", {
  method: "POST",
  body: { workspace_id: ws.id, created_by: uid, type: "PAYABLE", party_name: "PPCBank", total_amount: 1200, currency: "USD", interest_rate: 1.2, interest_period: "MONTH", start_date: "2026-06-01", due_date: "2027-05-31", note: "កម្ចីជួសជុលផ្ទះ" },
})
await as("/rest/v1/debts", {
  method: "POST",
  body: { workspace_id: ws.id, created_by: uid, type: "RECEIVABLE", party_name: "បងស្រី សុភា", total_amount: 100, currency: "USD", start_date: "2026-11-09", due_date: "2026-12-31", note: "ខ្ចីទិញថ្នាំ" },
})

// Monthly bills.
const bill = (row) => as("/rest/v1/recurring_bills", { method: "POST", body: { workspace_id: ws.id, created_by: uid, frequency: "MONTHLY", is_active: true, ...row } })
await bill({ title: "ភ្លើង EDC", kind: "ELECTRICITY", amount: 85000, currency: "KHR", due_day: 10, wallet_id: bankW.id })
await bill({ title: "ទឹកស្អាត", kind: "WATER", amount: 22000, currency: "KHR", due_day: 12, wallet_id: cashW.id })
await bill({ title: "អ៊ីនធឺណិតផ្ទះ", kind: "INTERNET", amount: 15, currency: "USD", due_day: 5, wallet_id: bankW.id })
await bill({ title: "ថ្លៃជួលផ្ទះ", kind: "RENT", amount: 150, currency: "USD", due_day: 3, wallet_id: bankW.id, category_id: cat("housing") })

// Budgets for the month.
const budget = (key, amount, currency) =>
  as("/rest/v1/budgets?on_conflict=workspace_id,category_id", { method: "POST", body: { workspace_id: ws.id, category_id: cat(key), amount, currency }, prefer: "resolution=merge-duplicates" })
await budget("food", 600000, "KHR")
await budget("transport", 120000, "KHR")
await budget("shopping", 50, "USD")

const wallets = await as(`/rest/v1/wallets_accounts?workspace_id=eq.${ws.id}&select=name,currency,balance,goal_target&order=sort_order`)
console.log("✓ Example data added:")
for (const w of wallets) console.log(`  ${w.name} ${w.currency} ${w.balance}${w.goal_target ? ` / ${w.goal_target}` : ""}`)
