# Task 096: Right-to-left layout: the Hebrew font, typed text in its own direction, the board and charts from the right

- **Status:** done
- **Type:** feature
- **Milestone:** M14 Hebrew and English
- **Epic:** none
- **Security review:** no, unless `next.config.*` changes or a font package is added (then the `security-reviewer` runs)
- **Zone / package:** `packages/ui` (`StackedBar` and `Meter` stories, the font module if shared), `apps/shell` and `apps/dashboard` (root layouts, the places that show typed text, `features/tasks/task-board.tsx`, `features/layout/sidebar-menu.tsx`, the home page), `e2e`
- **Feature file:** `docs/features/language.feature` (`@task:096`: "In Hebrew the layout mirrors and fits a phone", "Text people write keeps its own direction")
- **Depends on:** task 094 (done); task 135 (the lint rule, so the classes added here are logical, and the Storybook direction toggle the RTL stories use); ADR-0011. Can run alongside task 136.

Split on 2026-12-14 (tech lead, from the planner's readiness check): the lint rule, the CSS sweep and the Storybook toggle moved to task 135; the date and number formatters to task 136. The side menu on the start side was built by task 119 (M21, done).

## Why
In Hebrew the page has to read right to left: a font with Hebrew letters, the board's columns and the charts starting from the right, and English names or emails inside a Hebrew page (or Hebrew notes inside an English page) keeping their own direction.

## Scope
- **Font (owner, 2026-12-14: ship Heebo; the owner confirms it on the preview, no Heebo-versus-Assistant comparison):** Heebo through `next/font/google` (downloaded at build time and served by the app, no request to Google at runtime), weights the app uses, subsets `hebrew` and `latin`. Applied when the language is `he`, in both zones' root layouts (shell and dashboard); English keeps today's font stack.
- **Typed text keeps its direction:** `dir="auto"` on text people write or name, wherever it is shown on its own: project, customer, site, task and file names, notes, comments, reading text values, crew and partner names, and the workspace name and email in the side menu (task 119's parking lot: in Hebrew an English workspace name or email is cut with the ellipsis at the wrong end).
- **Board from the right:** in Hebrew the columns run To do → In progress → Done from the right (the grid follows `dir`; nothing may force a physical order). Moving a card with the keyboard follows what the user sees: in RTL, ArrowLeft moves it to the next column and ArrowRight to the previous one (`task-board.tsx` maps `ArrowRight` to +1 today).
- **Charts from the right (owner, 2026-12-14: the home page charts run right to left too, not only the board):** in Hebrew the home page's "Tasks by status" `StackedBar` starts its first segment (To do) at the right, its legend reads in the same order from the right, and the progress `Meter`s in the recent projects fill from the right. Flexbox and block layout follow `dir`, so this mostly needs guarding; the bar's rounded ends are fixed by task 135's sweep (`first:rounded-l last:rounded-r` today).
- **Pointing icons:** none today point left or right (task 135 sets the rule for new ones). Nothing to flip here unless one is added meanwhile.

## Out of scope
- The lint rule, the physical-class sweep and the Storybook toggle (task 135).
- Date and number formatting (task 136).
- Translating page text (tasks 097–100, 133).
- Hebrew calendar dates; time zones (task 041).

## Acceptance criteria
- [ ] In Hebrew the text is set in Heebo, no page scrolls sideways at 360 and 1024 px, the board's first column is on the right, the home page's charts run from the right, and the menu is on the right. ("In Hebrew the layout mirrors and fits a phone")
- [ ] `Meter` in RTL fills from the right and `StackedBar` in RTL puts its first segment on the right (their "right to left" stories, play functions comparing bounding boxes; QA runs them).
- [ ] A Hebrew note shows right to left inside the English page. ("Text people write keeps its own direction")
- [ ] In RTL, ArrowLeft moves a board card to the next column and ArrowRight to the previous one; in LTR it is unchanged (`task-board.test.tsx`).
- [ ] The side menu's workspace name and email carry `dir="auto"` (`sidebar-menu.test.tsx`).
- [ ] The task board has a "right to left" story (task 135's toolbar) with no a11y violations.
- [ ] No request to `fonts.googleapis.com` or `fonts.gstatic.com` when a page loads (QA, network tab on a production build).
- [ ] `pnpm --filter @repo/e2e screenshots` in Hebrew attached to the PR.

## Security notes
No data, roles, actions or access change. The font is downloaded at build time and served from the app's own origin; no runtime third-party request and no new runtime dependency (`next/font` is part of Next.js). If the build can't reach Google Fonts (CI or the Docker build), switch to `next/font/local` with the woff2 files and the OFL licence committed; a font package from npm instead is a new dependency and brings in the `security-reviewer`.

## Approach (brief)
- **Red first:** remove `@wip` from the two `@task:096` scenarios and add the new steps; show the red run (the font and note steps fail today; the board step may already pass, since the grid follows `dir`, which is fine: it guards it).
- **Font:** one `heebo` definition (`variable: "--font-hebrew"`), applied on `<html>` when the locale is `he`; the Tailwind `font-sans` stack starts with the variable in Hebrew. If `next/font` can't be called from `packages/ui` in both zones, define it in each zone's layout (two lines, same options).
- **`dir="auto"`:** a sweep of the components that render typed values; where a value sits in a sentence ("Started by {name}"), wrap the value in `<bdi>` instead.
- **Board keyboard:** read the direction from the closest `[dir]` (or the document) inside the key handler; unit test both directions.
- No ADR: ADR-0011 already decides the font and `dir="auto"`. `docs/ARCHITECTURE.md`: one line on the font and on `<bdi>` for typed values inside sentences.
- Reviewers: `reviewer`; `access-auditor` not needed (no page changes how it reads the session or the workspace); `security-reviewer` only under the condition above.

## Test plan
- **Acceptance:** `language.feature` `@task:096`, reusing `my screen is {int} pixels wide`, `the page does not scroll sideways`, `the page is right to left`, `the page is left to right`, `I add the note {string}` and `the menu is on the right` (defined by task 119, `e2e/steps/layout.steps.ts`).
- **New steps:**
  - `the text is set in the {string} font`: the computed `font-family` of `<body>` starts with a family whose name contains the string (`next/font` names it `__Heebo_<hash>`);
  - `the board's first column is on the right`: the first column of the board in DOM order (To do) has a larger `x` than the last (Done); language-independent, so translating the headings (task 098) doesn't touch it;
  - `every chart runs from the right`: for each chart (`figure` with a legend) on the page, the first legend item has a larger `x` than the last, and when the bar has two or more segments the first segment has a larger `x` than the last; for each `meter`, its fill's right edge is at the track's right edge. Language-independent like the board step;
  - `the note {string} reads right to left`: the element showing the note resolves to `direction: rtl` (computed style, which `dir="auto"` sets from the first strong character).
- **Unit/component:** board keyboard in both directions; `SidebarMenu` `dir="auto"`.
- **Storybook:** `StackedBar` and `Meter` in RTL with play functions; the task board in RTL.

## Open questions
None. Answered by the owner on 2026-12-14:
1. **Font:** ship Heebo; the owner confirms it on the preview. No Heebo-versus-Assistant comparison step.
2. **Charts:** in Hebrew the home page charts run right to left too, not only the task board (scope and the "every chart runs from the right" step above).

## Progress log
- 2026-11-11 – Drafted with `language.feature` (`@wip`).
- 2026-12-14 – Split (tech lead): lint rule, sweep and Storybook toggle → task 135; formatters → task 136. Scope here: font, `dir="auto"` (with task 119's menu item), board and charts from the right. Scenario "In Hebrew the layout mirrors and fits a phone" gains the font, board and chart lines; "Dates follow the language" moved to `@task:136`.
- 2026-12-14 – Owner: ship Heebo (confirmed on the preview, no comparison step); the home page charts run right to left in Hebrew too.
- 2026-12-14 – Started in lane 1 (`feat/right-to-left-layout`), on main with 135 and 136 merged.
- 2026-12-14 – Red (spec-writer): `@wip` off both scenarios; steps for the font, the board, the charts and the note; RTL tests in `task-board.test.tsx` and `sidebar-menu.test.tsx`; RTL stories for `Meter`, `StackedBar` and the task board. Red on the font and the note; with the font step bypassed, the rest of the mirrors scenario (360 px, board, menu, charts) already passes, so those steps guard.
- 2026-12-14 – Green (implementer): side menu workspace name and email `dir="auto"`; board arrow keys by reading direction (`board-keys.ts`, Node unit test red first); `dir="auto"` / `<bdi>` sweep of typed text (dashboard pages and components, `ContactRow`); Heebo via `next/font/google` in both root layouts with `--font-hebrew` in the `font-sans` stack. No `next.config.*` change, no new package. Both `@task:096` scenarios pass; production builds serve the font from `/_next/static/media/` (shell) and `/dashboard/_next/static/media/` (dashboard).
- 2026-12-14 – Fix round 1 (implementer): `dir="auto"` on visit notes, crew names, task description, site access notes, addresses, form description, visit names and typed reading labels and choices; `<bdi>` for names inside sentences; table values wrapped instead of the `<th>`; Heebo `preload: false` (the font step still sees it loaded); board direction selector without the `i` flag; theme.css notes the stack copies Tailwind 4.3.5's default.
- 2026-12-14 – QA PASS (lane 1): @task:096 2/2; lint, typecheck and node units green; production build serves Heebo from `/_next/static/media` with no Google request (live check on the shell), no preload on English pages. The orchestrator ran the Meter, StackedBar and TaskBoard RightToLeft play functions on the built Storybook: all finished, no axe violations. Full e2e and jsdom tests on CI. In review.
- 2026-12-14 – Done: PR #170 merged (verify, e2e, security, deploy green).

## Parking lot
- Hebrew calendar dates alongside Gregorian ones.
- Typed text in inputs and textareas: `dir="auto"` while typing.
- A second task in another status in "In Hebrew the layout mirrors and fits a phone", so the chart step also checks segment order (today only the `StackedBar` story does).
- A check that English pages keep the system font (not Heebo).
