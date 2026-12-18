# Task 142: Locale number format for file sizes and readings

- **Status:** done
- **Type:** feature
- **Milestone:** M14 Hebrew and English
- **Epic:** none
- **Security review:** no
- **Zone / package:** `apps/dashboard` (`features/attachments/format-size.ts` and its callers `attachments-section.tsx`, `reports-section.tsx`; `features/readings/reading-values.ts` and the reading page), possibly `packages/i18n` (`format.ts`), `e2e`
- **Feature file:** `docs/features/language.feature` (`@task:142`, one new scenario)
- **Depends on:** task 136 (done; `formatNumber` in `@repo/i18n`), task 100 (done; the parking-lot line this task picks up).

Live progress (lane, step, blockers) is on the board: `python3 scripts/task.py show 142`.

From task 100's Parking lot (2026-12-17): "File sizes (`formatSize`: "1.5 MB") and reading numbers ("230 V") are not yet formatted through `formatNumber`; units stay Latin in Hebrew."

## Why
Every other number on a Hebrew page goes through `@repo/i18n` (task 136), but a file's size and a number reading are still printed with `toFixed` / `String(value)`: no grouping ("12345 V"), and nothing that follows the page language.

## Scope
- **File sizes:** `formatSize(bytes)` takes the `Locale` and formats its number through `@repo/i18n` (keeping today's B / KB / MB steps and one decimal for MB). Its callers (`attachments-section.tsx`, `reports-section.tsx`) pass the page locale (task 136's `pageLocale()` or the provider).
- **Readings:** `readingValueShown` formats a number value through `formatNumber` (the locale it already takes), then the unit as the admin typed it. A reading is never rounded: every digit stored is shown. Note: `formatNumber` as task 136 left it (`Intl.NumberFormat` defaults) rounds to 3 decimals (0.12345678 shows "0.123"), so readings need a path that keeps every decimal.
- **Units:** the tech-lead decides whether byte units are translated in Hebrew (`Intl.NumberFormat` `style: "unit"`, or catalogue keys) or stay Latin; reading units are admin-typed text and stay as typed (ADR-0011, task 100). The decision and the exact Hebrew output go in Open questions for the owner's wording review (not a gate).
- **Direction:** in a Hebrew page "1.2 MB" and "230 V" must read number-then-unit as in English (not reordered by the bidi algorithm). Today the value inherits the page's right-to-left direction, so a Hebrew page shows "230 V" as "V 230".

## Out of scope
- Translating admin-typed units ("V", "A").
- Number inputs on the reading form (what people type).
- Other numbers already through `formatNumber` (overview).

## Acceptance criteria
- [ ] In Hebrew, a number reading shows grouped by the language ("12,345 V" for 12345), with its unit as typed. → scenario "Reading numbers follow the language"
- [ ] In Hebrew, a reading's value (and a file size) reads number-then-unit, left to right. → same scenario (reading); file size: component test of `attachments-section` / `reports-section`
- [ ] `formatSize` gives the B / KB / MB forms in both languages; `readingValueShown` formats numbers by locale without rounding (e.g. 0.12345678 shows every digit). → unit tests `format-size.test.ts`, `reading-values.test.ts`
- [ ] English pages show the same sizes and readings as before, except grouping of values of 1,000 or more; every existing scenario passes unchanged (readings.feature's "230 V"). → full e2e suite on CI
- [ ] No `toFixed` / `String(number)` left for shown sizes or readings. → review

A file size has no Hebrew scenario: B and KB stay under 1,000 and MB under 50, so with Latin units a Hebrew page prints the same digits as today; the unit tests carry it. If the tech-lead translates byte units, a scenario can be added then.

## Security notes
No data, roles or access change. Display only; the diff touches none of the security-sensitive paths in `docs/SECURITY.md`.

## Approach (brief)
Extend task 136's `formatNumber` instead of adding helpers in the app; byte units stay Latin; the size gets an LTR isolate in markup; the reading keeps its `dir="auto"`.

- **`packages/i18n/src/format.ts`:** `formatNumber(value, locale, options?)` with `options: { fractionDigits?: number | "all"; grouping?: boolean }`. If you leave `options` out, nothing changes (Intl defaults, so the overview stays the same). `fractionDigits: n` sets `minimumFractionDigits = maximumFractionDigits = n` (so "1.0 MB" keeps its zero). `fractionDigits: "all"` sets `maximumFractionDigits: 100`. ICU then prints the double's shortest round-trip digits (the same digits as `String(value)`, but never in exponent form), so nothing is rounded. Checked: 0.12345678 → "0.12345678", 0.1 + 0.2 → "0.30000000000000004", 1e-7 → "0.0000001", 123456789.123456789 → "123,456,789.12345679". `grouping: false` sets `useGrouping: false`. The formatter cache key becomes locale plus options. Export the options type from `index.ts`.
- **`features/attachments/format-size.ts`:** `formatSize(bytes, locale)` keeps today's steps and rounding. It calls `formatNumber(…, locale, { fractionDigits: 0 | 0 | 1, grouping: false })` and appends a literal " B" / " KB" / " MB". Both callers already take `locale` as a prop (no prop or story change). They wrap the size in `<bdi dir="ltr">` (the element carries the direction; nothing is added to the string).
- **`features/readings/reading-values.ts`:** a number value → `formatNumber(value, locale, { fractionDigits: "all" })`, then " " + unit as typed. The reading page keeps `<dd dir="auto">`, which must not be removed.
- **No other files** (no catalogue keys, no migration, no data, no actions). Reviewers: **reviewer only**. The access-auditor and security-reviewer are not needed (display only; none of `docs/SECURITY.md`'s paths). No infra, no ADR (no new dependency or pattern; units stay as today). No split needed.

Decisions (owner: not a gate; listed for wording review in Open questions):
1. **Byte units stay Latin (B / KB / MB) in both languages, as literal text, not Intl `style: "unit"`.** Checked on Node 23.6 (ICU 76.1, CLDR 46). he-IL `short`/`narrow` gives "0 בייט", "84 kB", "1.2 MB": Hebrew for bytes but Latin for kB and MB, a mix. he-IL `long` gives "84 קילו-בייט", "1.2 מגה-בייט": correct Hebrew, but long. en-US `short` gives "0 byte" and "84 kB", and `narrow` gives "0B". That changes every English size ("0 B" → "0 byte", "KB" → "kB"). These strings also come from the server's ICU data, and CI and prod run Node 22 (`.nvmrc`), not the 23.6 checked here, so the exact unit text could change with a Node upgrade. Literal units are what users see today, and they don't depend on any ICU version.
2. **Readings keep every decimal with `formatNumber(…, { fractionDigits: "all" })`.** This extends task 136's formatter instead of adding a helper in the app. `maximumFractionDigits: 100` (allowed since Node 20) prints exactly the digits the stored double has.
3. **Direction.**
   - **Size:** `<bdi dir="ltr">` around the size inside the RTL caption line, so it shows "1.2 MB" and not "MB 1.2". The unit is always Latin, so a fixed `ltr` is right. Markup is better than U+2066..U+2069 marks: task 100 used U+2068..U+2069 only because its values were inside plain-text messages, and marks here would leak into the string tests and into copy-paste.
   - **Reading:** the `<dd dir="auto">` already set on the reading page resolves "12,345 V" / "230 V" to LTR from its first strong character "V". So the task's "shows V 230 today" is true for file sizes, not for readings. Keep `dir="auto"`, not a fixed `ltr`. With an admin-typed Hebrew unit ("230 וולט") it resolves RTL, which still reads number-then-unit in Hebrew. A Hebrew negative number starts with U+200E (CLDR's he minus sign: "‎-5"), which also resolves LTR. The `@task:142` step "reads left to right" guards this.
4. **English sizes don't change: `grouping: false` for sizes only.** Grouping would only touch 1000–1023 B and 1000–1024 KB, and turning it off costs one option. English keeps "0 B", "1023 B", "84 KB", "1024 KB", "1.0 MB", "1.2 MB", "50.0 MB" (`format-size.test.ts` stays as is, plus the new locale argument). Readings do group, as the acceptance asks: English "12345 V" becomes "12,345 V", the only English change. "230 V" stays, so `readings.feature` passes unchanged.

Risks: small. `formatNumber`'s default output must not change (overview); the formatter cache must key on the options (a test that formats with and without options in the same run). `Math.round` versus Intl's half-expand, and `toFixed(1)` versus Intl's one digit, agree for sizes: bytes / 2^20 is an exact binary fraction, and the boundary tests below pin it.

## Test plan
- Acceptance: `language.feature` "Reading numbers follow the language" (`@task:142`). Its new step "the value … reads left to right" checks that the element holding the exact text has a computed `direction` of `ltr`. That holds through `dir="auto"`, so the step does not depend on how the direction is set.
- Unit, `packages/i18n/src/format.test.ts`: the default is unchanged (12345 → "12,345", 0.12345678 → "0.123" in both languages). `fractionDigits: "all"`: 0.12345678, 0.1 + 0.2 → "0.30000000000000004", 1e-7 → "0.0000001", 12345.5 → "12,345.5", both languages. `fractionDigits: 1`: 1 → "1.0". `grouping: false`: 1023 → "1023". he negative: -5 → "\u200E-5" (pins the LRM). Cache: the same locale with and without options in one test gives both forms.
- Unit, `format-size.test.ts`: today's English cases with `"en"`, unchanged ("0 B", "1023 B", "1 KB", "84 KB", "1024 KB", "1.0 MB", "1.2 MB", "50.0 MB"). The same cases with `"he"` give the same text (Latin units, no grouping). Boundaries: 1023/1024 and 1024²−1/1024².
- Unit, `reading-values.test.ts`: 12345 V → "12,345 V" (en and he); 230 V → "230 V"; 0.12345678 without a unit → "0.12345678"; 4.5 without a unit → "4.5"; the unit exactly as typed (e.g. "kWh", "וולט"); a negative in he. Existing cases stay.
- Component: new `attachments-section.test.tsx` / `reports-section.test.tsx` (or one for each, rendered with `locale: "he"`). The size text "1.2 MB" sits in an element with `dir="ltr"`.
- Storybook: no prop changes, so no story changes; existing stories still render.
- E2E: run only `@task:142` locally; the full suite on CI covers "English unchanged" (readings.feature "230 V", attachment scenarios).

## Open questions
None blocking.

**Owner wording review (not a gate)** (tech-lead decisions above; outputs checked with Node's `Intl`):
- Byte units stay Latin in Hebrew. File size 1,240,000 bytes: Hebrew "1.2 MB", English "1.2 MB". 86,000 bytes: Hebrew "84 KB", English "84 KB". Shown left to right on a Hebrew page. Not chosen: Intl's Hebrew units "1.2 מגה-בייט" / "84 קילו-בייט" (long form) or "84 kB" with "0 בייט" (short form, mixed).
- Reading 12345 with unit "V": Hebrew "12,345 V", English "12,345 V" (was "12345 V"). Reading 230 with unit "V": Hebrew "230 V", English "230 V". Every decimal kept (0.12345678 stays "0.12345678").
- English sizes don't change (no grouping on sizes: "1023 B", "1024 KB").

## Progress log
- 2026-12-18 – Drafted from task 100's parking lot; started in lane 3 (branch `feat/number-format-sizes-readings`).
- 2026-12-18 – Planner: criteria mapped; one `@wip` scenario added to `language.feature` (new step: a value reads left to right); READY.
- 2026-12-18 – Tech-lead: approach and test plan. `formatNumber` options (`fractionDigits`, `grouping`); Latin byte units; `<bdi dir="ltr">` on sizes; reading keeps `dir="auto"`; reviewer only.
- 2026-12-18 – Spec-writer: `@wip` removed; step "the value … reads left to right" (computed `direction: ltr`). Red: the scenario fails at "12,345 V" not found (page shows "12345 V"). Red unit tests: `format.test.ts` options (4 fail, typecheck), `reading-values.test.ts` grouping and he negative (2 fail), `format-size.test.ts` with locale (red at typecheck only; runtime ignores the extra argument). Component tests left to the implementer.
- 2026-12-18 – Implementer: green. `formatNumber` options (`fractionDigits`, `grouping`; cache keyed on locale plus options; `NumberFormatOptions` exported); `formatSize(bytes, locale)` with Latin units, no grouping; both callers wrap the size in `<bdi dir="ltr">`; `readingValueShown` formats numbers with `fractionDigits: "all"` (reading page keeps `<dd dir="auto">`). Component tests `attachments-section.test.tsx`, `reports-section.test.tsx` (Hebrew, the size in an element with `dir="ltr"`) committed red first (`test: task 142 red, sizes read left to right`), run against the old markup: 2 failed, AttachmentsSection `expect(element).toHaveAttribute("dir", "ltr")` (the size sat in the caption `<div>`), ReportsSection `Unable to find an element with the text: 84 KB` (the size shared its `<div>` with the uploader and date). ARCHITECTURE.md: one line on the options (`fractionDigits` narrowed to `0 | 1 | 2 | 3 | "all"` after review). No story changes (no prop changes).
- 2026-12-18 – Review (reviewer, security-reviewer for the `.claude/` rule line): no blockers. Fix round 1: the two component tests moved to their own red `test:` commit (a03d383) before the `feat:` commit (4db61d2); the `tagName` checks dropped; `fractionDigits` narrowed to `0 | 1 | 2 | 3 | "all"`. Tech-lead turned the repeated lesson (095, 142) into a rule in `.claude/agents/implementer.md`. Security: one Info, pre-existing (bidi controls in admin-typed units) → SEC-66.
- 2026-12-18 – QA PASS (lane 3): units 1,282 (shim), lint and typecheck 11/11, `@task:142` 1/1, readings (`@task:061`, 12/12 after re-running 3 setup timeouts under load) and attachments/reports (23/23). Merged origin/main (tasks 143, 144). Full e2e on CI (owner decision). In review.
- 2026-12-18 – Done: PR #190 merged with CI green (verify, e2e on all 4 shards, db, security).

## Parking lot
- SEC-66: strip bidi controls from admin-typed units, labels and options (`cleanText`).
