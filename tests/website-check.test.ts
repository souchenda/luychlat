import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"

// Website/ is not in the Docker build context (.dockerignore): checked locally and before every push.
const here = existsSync(join(process.cwd(), "Website/index.html"))

describe("luychlat.com passes its quality gate (founder, 28/10/2026 — «the whole world sees it»)", { skip: !here && "Website/ is not in the build context" }, () => {
  it("no forbidden word, no untranslated text, no broken link or missing file on any page (scripts/website-check.mjs)", () => {
    const r = spawnSync(process.execPath, ["scripts/website-check.mjs"], { encoding: "utf8" })
    assert.equal(r.status, 0, r.stdout + r.stderr)
  })
  // deploy/ and .githooks/ are not in the Docker build context (regression 29/10/2026: this read failed the build there).
  const deployHere = existsSync(join(process.cwd(), "deploy/update.sh")) && existsSync(join(process.cwd(), ".githooks/pre-push"))
  it("a release that changes the website publishes it on its own, gated before the push (founder, 29/10/2026)", { skip: !deployHere && "deploy/ is not in the build context" }, () => {
    const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8").replace(/\r\n/g, "\n")
    // In minutes, before the app's build (founder, 29/10/2026 — «why 45 minutes?»): auto-update syncs the website right
    // after its fetch; update.sh syncs again after a release (the safety net).
    const auto = read("deploy/auto-update.sh")
    assert.ok(auto.indexOf("bash deploy/website-sync.sh") > auto.indexOf("git fetch --quiet origin master"))
    assert.ok(auto.indexOf("bash deploy/website-sync.sh") < auto.indexOf("exec ./deploy/update.sh"))
    // A website-only release is not an app build (founder, 5/11/2026 — «only what is relevant»): marked deployed, no rebuild.
    const notApp = new RegExp(auto.match(/^NOT_APP='([^']+)'/m)![1])
    for (const f of ["Website/index.html", "Website/en/personal.html", "docs/x.md", "scripts/website-i18n.mjs", "deploy/landing-publish.sh"]) assert.ok(notApp.test(f), f)
    for (const f of ["src/app/page.tsx", "deploy/update.sh", "ROADMAP.md", "supabase/migrations/x.sql", "tests/website-check.test.ts", "package.json"]) assert.ok(!notApp.test(f), f)
    assert.ok(auto.indexOf('echo "$target" > deploy/.deployed') < auto.indexOf("exec ./deploy/update.sh"))
    assert.ok(auto.indexOf("bash deploy/website-sync.sh") < auto.indexOf('echo "$target" > deploy/.deployed')) // published first
    const update = read("deploy/update.sh")
    assert.ok(update.indexOf("bash ./deploy/website-sync.sh HEAD") > update.indexOf("git rev-parse HEAD > deploy/.deployed"), "only after the app is live")
    const sync = read("deploy/website-sync.sh")
    assert.match(sync, /git diff --quiet "\$last" "\$target" -- \$paths/) // only when the website changed
    assert.match(sync, /git archive "\$target" Website deploy\/landing-publish\.sh/) // the target's own copy, the checkout untouched
    assert.match(sync, /LANDING_REPO="\$\(pwd\)" WEBSITE_SRC="\$tmp\/Website" sh "\$tmp\/deploy\/landing-publish\.sh"/)
    assert.match(sync, /git rev-parse "\$target" > "\$stamp_file"/) // published once per change
    assert.match(read("deploy/landing-publish.sh"), /SRC=\$\{WEBSITE_SRC:-"\$REPO\/Website"\}/)
    assert.match(readFileSync(join(process.cwd(), ".githooks/pre-push"), "utf8"), /node scripts\/website-check\.mjs/)
  })

  // Regression (30/11/2026): luychlat.com/manual answered 404 after its release — the page, its styles and its pictures
  // were in Website/ but not on landing-publish.sh's list, so «Published 42 files» quietly left them out.
  it("every page of the site and every file a page uses is on the publish list", { skip: !deployHere && "deploy/ is not in the build context" }, () => {
    const pub = readFileSync(join(process.cwd(), "deploy/landing-publish.sh"), "utf8")
    const files = new Set(pub.match(/^FILES="([^"]+)"/m)![1].split(/\s+/).filter(Boolean))
    const loop = pub.match(/for l in en zh; do for p in ([a-z -]+); do FILES="\$FILES \$l\/\$p\.html"; done; done/)!
    for (const l of ["en", "zh"]) for (const p of loop[1].trim().split(/\s+/)) files.add(`${l}/${p}.html`)
    const i18n = readFileSync(join(process.cwd(), "scripts/website-i18n.mjs"), "utf8")
    for (const [, file] of i18n.matchAll(/\{ name: "[^"]*", file: "([^"]+)"/g)) {
      assert.ok(files.has(file), `${file} is not published`)
      const html = readFileSync(join(process.cwd(), "Website", file), "utf8")
      for (const [, ref] of html.matchAll(/(?:src|href)="([^"#?:]+\.(?:css|js|jpg|png|webp|svg))"/g)) assert.ok(files.has(ref), `${file} uses ${ref}, which is not published`)
    }
  })

  // Regression (Search Console, 9/11/2026): /personal.html, /personal/ and /index.html were second addresses of a page.
  it("one address per page: .html, a trailing slash and index answer 301 to the clean address, never the 404 page", { skip: !deployHere && "deploy/ is not in the build context" }, () => {
    const pub = readFileSync(join(process.cwd(), "deploy/landing-publish.sh"), "utf8")
    const rules = [...pub.matchAll(/if \(\$request_uri ~ "([^"]+)"\) \{ return 301 \/\$1; \}/g)].map((m) => new RegExp(m[1]))
    assert.equal(rules.length, 2)
    const to = (u: string) => { for (const r of rules) { const m = r.exec(u); if (m) return "/" + m[1] } return null }
    const cases: [string, string | null][] = [["/personal.html", "/personal"], ["/personal/", "/personal"], ["/en/privacy.html", "/en/privacy"], ["/index.html", "/"], ["/zh/index.html", "/zh/"],
      ["/", null], ["/en/", null], ["/personal", null], ["/404.html", null], ["/no-such-page", null], ["/sitemap.xml", null]]
    for (const [u, want] of cases) assert.equal(to(u), want, u)
  })
})
