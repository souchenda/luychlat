// Deploy scripts that must not cry wolf or fill the disk (founder, 30/12/2026 — the ops sweep). The Docker build's test
// context has no deploy/ (the founder's server files): every check is skipped there and runs on a developer's machine
// and in the pre-push hook.
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { describe, it } from "node:test"

const read = (p: string) => (existsSync(p) ? readFileSync(p, "utf8") : null)

describe("deploy reliability", () => {
  it("bot activation: setWebhook 3 tries, then getWebhookInfo before «failed» (30/12 22:20 said failed, it was set)", () => {
    const sh = read("deploy/bot-activate.sh")
    if (sh === null) return
    assert.match(sh, /for \(let i = 0; i < 3 && hook !== "ok"; i\+\+\)/)
    assert.match(sh, /setTimeout\(r, 2000 \* i\)/)
    assert.match(sh, /api\("getWebhookInfo"\)[\s\S]{0,120}info\.result\.url === want\) hook = "ok_already_set"/)
    // The node program sits in single quotes: one more would end it and print the token's command line.
    const program = sh.slice(sh.indexOf("app node -e '") + "app node -e '".length, sh.indexOf("' 2>/dev/null ||"))
    assert.ok(program.length > 500 && !program.includes("'"))
    // The token never leaves the container's environment: never echoed, never in an argument.
    assert.doesNotMatch(sh, /\$\{?TELEGRAM_BOT_TOKEN/) // the shell never expands its value
    assert.doesNotMatch(sh, /-e TELEGRAM_BOT_TOKEN/)
  })

  it("the deploy log is rotated: weekly, 4 kept, compressed, copytruncate — installed only when missing or different", () => {
    const conf = read("deploy/logrotate-luysmart")
    const update = read("deploy/update.sh")
    if (conf === null || update === null) return
    assert.match(conf, /^\/var\/log\/luysmart-deploy\.log\b/m)
    for (const d of ["weekly", "rotate 4", "compress", "copytruncate", "missingok"]) assert.match(conf, new RegExp(`^\\s+${d}$`, "m"), d)
    assert.match(update, /if \[ -d \/etc\/logrotate\.d \] && ! cmp -s deploy\/logrotate-luysmart \/etc\/logrotate\.d\/luysmart-deploy; then/)
    assert.match(update, /install -m 0644 deploy\/logrotate-luysmart \/etc\/logrotate\.d\/luysmart-deploy \|\| echo/)
  })
})
