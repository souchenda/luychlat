---
name: poster-preflight
description: Pre-flight for any App Luy Chlat poster (tip, quote, holiday, Sil day, Islamic, special event) — render it locally, look at it, and check the brand and wording rules before it can reach «LCA Approval». Use whenever poster code, poster copy or a backdrop changes.
---

# Poster pre-flight (the founder must never be the one who catches it — 29/10/2026)

1. Read `docs/BRAND_DESIGN_SYSTEM.md` (four pillars, royal protocol, Islamic terminology, the checklist).
2. **Render** the poster locally with realistic copy (the longest title it must hold, too) to the scratchpad, and
   **look at the PNG** (Read the image). Send it to the founder with SendUserFile when he should see it.
3. **Check, on the image:**
   - no lone last word on a line (`wrap()` in `poster-kit.ts` balances it — never a custom line breaker);
   - no word split mid-word, no space lost between words;
   - 0-9 digits (`latinCanvas`) — Khmer numerals only on royal / national commemorations;
   - natural Khmer, no translated idiom; the brand «អេប លុយឆ្លាត»; no italics;
   - text clear of the frame's ornaments and the photo; contrast readable on a phone;
   - no pig imagery; official royal portraits only;
   - the right channel family (religious separation).
4. Hand the copy to the `khmer-copy-editor` agent, and religious / royal content to `religious-content-guardian`.
5. Add a guard test for any phrase or layout the founder rejected.
6. Only then ship (`ship-release`). Publishing stays preview-first: ✅ / 🚀 in «LCA Approval».
