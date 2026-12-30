---
name: ship-release
description: The App Luy Chlat release procedure — targeted tests, Khmer commit line, one batched push on the founder's «go», then the mandatory post-deploy health check and phone notification. Use whenever work is ready to commit, push or deploy.
---

# Ship a release (App Luy Chlat)

1. **Test only what changed** (founder, 5/11/2026): write the changed files, one per line, to a list file, then
   `node scripts/affected-tests.mjs <list file> | tr -d '\r' | xargs -n 40 npx tsx --test` (it reads the list from that file),
   `npx tsc --noEmit -p .`, `npx eslint <changed files>`. Never the full `npm test`. Or hand this to the `qa-tester` agent.
2. **A bug fix carries its regression test.** Never weaken a golden test.
3. **Commit** — conventional subject, the founder's reason and date in brackets; the body has one line
   `Khmer: …` (one natural sentence, ≤ 80 characters, what changed for people, no jargon) and ends with the
   `Co-Authored-By` line the session gives.
4. **Batch:** all pending work in one push → one build.
5. **Ask for «go».** Never push without the founder's explicit «go» in this session.
6. **Before pushing:** `ssh luychlat-prod 'pgrep -fa "[b]uild-apk"'` must print nothing (never push during an APK build).
7. **Push** to `master`. The Droplet's 5-minute cron deploys (migrations → build with affected tests → blue/green).
   A `-- contract:` migration waits for 22:00–06:59.
8. **Health check** once live — the `ops-health-checker` agent, Mode A (it waits until the commit is live).
9. **Tell the founder:** a PushNotification to his phone, then a short Khmer reply («បង …»): what is live, the
   health line, anything he must do (🟡).
