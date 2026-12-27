# Workflow — how GitHub issues get judged, routed, and worked

The evergreen process for working this repo with Claude Code: how to triage an
issue, which model runs it, how the implementation loop goes, and which gates a
change must pass before it merges. The issue brief is the intent; the code is
the source of truth for the _how_.

(This replaces `docs/issue-pipeline.md`, which also tracked the original
build-out phases — that history lives in the closed milestones, issues #6–#16
and #33/#36/#40, and their PRs.)

## Issues are the unit of work

- One issue per task, with intent + acceptance criteria in the brief.
- **Papercuts get their own small issues too** — log each one as it's noticed,
  with just enough context to act on later (what/where, a screenshot or console
  line if that's the evidence). The earlier running grab-bag issue (#33) worked
  until items ballooned mid-batch; it's closed — don't revive the pattern.
- If an issue grows past its brief (design-heavy, risks core behaviour),
  **split the extra scope to a new issue rather than stretch the one in
  flight** — carry the design notes across (#33 → #46 is the pattern).

## Triage: route each issue to a model

Every agent-runnable issue carries exactly one label:

- **`model:fable`** — complex, UI-sensitive, or security-critical work; anything
  touching the reader/editor interaction surfaces, auth, or many files at once.
- **`model:opus`** — well-specified tasks that mirror patterns already in the
  codebase (a new admin CRUD page shaped like an existing one, a mechanical
  sweep, a contained bug fix with a clear reproduction).

Issues only a person can do (accounts, DNS, deploys) are labelled **`human`**.

## The loop, per issue

1. **One subagent per issue** (Claude Code Agent tool). For `model:opus` issues,
   pass the `model: "opus"` override; `model:fable` issues use the default.
2. **Sequential, not parallel** — a single shared working tree, no git
   worktrees. One issue at a time.
3. **Branch per issue**, cut from up-to-date `main`.
4. **The agent does NOT commit.** It implements, verifies, and reports back.
5. **The orchestrator reviews the full diff**, re-runs verification itself,
   fixes findings directly, commits, and opens the PR. Merge `main` into the
   branch first if `main` has moved.
6. **The user's browser pass** on the PR is a required gate for anything with a
   UI surface (see below), then the user merges.

## Why the review pass is load-bearing

Nearly every agent run during the build-out needed at least one orchestrator fix
before it was safe to merge — spoofable headers, race conditions, focus-stealing,
state clobbering (#6–#10 in the archive). Keep the pass; it is not ceremony.
The durable lessons:

- **Client→server transport bugs are invisible to server-side verification.**
  ProseMirror's null-prototype `attrs` silently broke server actions (#13); a
  client-only theme toggle and lazy-loaded images silently broke PDFs (#16).
  Only a real browser pass catches this class — that's why it's a gate, not a
  courtesy.
- **Verify end-to-end yourself when possible** instead of leaning on the user's
  pass: headless Chromium is installed (DB-minted session cookie + curl +
  `pdftoppm` verifies PDFs; screenshots + keyboard walkthroughs verify UI).
- **Mechanical claims deserve mechanical checks.** "Moved verbatim" was verified
  by scripting old-vs-new class-string equality (#40); "hex↔token equivalent"
  by scripting the conversion (#14). Cheap to write, ends the argument.
- **Keep unrelated formatting drift out of PRs.** Format the files the branch
  touches; leave `main`'s pre-existing drift alone (#16).

## Required gates, by change type

| If the change touches…                | Then…                                                                                                                                                                                                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anything with a UI surface            | The user's browser pass on the PR is required (and do a headless Chromium pass first)                                                                                                                                                                         |
| Palette tokens / brand CSS            | `npx tsx scripts/dev-contrast-gate.mts` — WCAG AA must hold for **every** brand (`docs/design-principles.md` §6)                                                                                                                                              |
| Print-visible rendering (PDF path)    | Bump `RENDER_VERSION` in `src/app/api/issues/[number]/pdf/route.ts` **in the same commit** (it cache-busts stored PDFs)                                                                                                                                       |
| The content model (`CONTENT_VERSION`) | Update the seed to author the new shape, keep one deliberate legacy page (see `docs/database.md`)                                                                                                                                                             |
| Body-text alignment / hyphenation     | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-text-alignment-gate.mts <base-url>` against a local dev server — compatibility, seed, flow, keyboard controls, autosave, readers and PDF geometry (#238)                                                |
| Text colour / typeface (content v11)  | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-text-paint.mts`, then `… dev-text-paint-gate.mts <base-url>` on a local dev server — the paint mark, assistant tools, editor bars, readers and PDF fonts (aboard #24)                                 |
| Two-column text (content v12)         | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-text-columns.mts`, then `… dev-text-columns-gate.mts <base-url>` on a local dev server — bands, moves, the split, readers, PDF (aboard #23)                                                           |
| List bullets (content v13)            | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-bullets.mts`, then `… dev-bullets-gate.mts <base-url>` — attrs and leniency, image sites, the split, the carry; menus, new, joined and nested lists, readers (aboard #4)                              |
| Unlocked cover items (content v14)    | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-ai-tools.mts`, then `… dev-cover-free-gate.mts <base-url> [shots]` — unlock in place, drag, snap, undo, arrows, Lock; readers, print, thumbnail, phone order (aboard #324)                            |
| The members CSV parser                | `npx tsx scripts/check-parse-members-csv.mts` — the header/delimiter cases an admin's export throws at it (#94)                                                                                                                                               |
| A SQLSTATE / driver-error check       | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-unique-violation.mts` — drizzle wraps driver errors, so the code must be read off the `cause` chain (#271)                                                                                            |
| Issue numbering / the publish flow    | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-issue-number-gate.mts <base-url>` — a numberless draft, the proposal, an edited number, the refusals, delete-and-reuse, archive order, a race (#270)                                                    |
| Moving blocks between pages           | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-move-block-gate.mts <base-url>` — arrows across page edges, "Move to page…", one undo step each, autosave, the cover and full-page refusals, the overflow marker on arrival, keyboard and a zoom (#406) |
| Keyboard reordering of blocks         | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-list-keyboard-drag-browser.mts <base-url>` — a tall photo among one-line blocks steps one block per arrow press to both ends, Escape cancels (#55); covers in `check-cover-order-browser.mts`         |
| Cover text fields (rich editor)       | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-cover-first-edit-gate.mts <base-url>` — a new cover opens placed, an older one keeps caret and text through its first edit; native replace (fill, insertText, paste) lands                              |
| Any modal dialog                      | `npx tsx scripts/dev-dialog-a11y-gate.mts <base-url>` — role/name, Escape, the focus trap and focus restore, per dialog (#130); adds and removes its own scratch sponsor on an empty table                                                                    |
| The member profile / avatar route     | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-profile-gate.mts <base-url>` and `dev-asset-lifecycle-gate.mts <base-url>` — names, avatars and their refusals, email, the admin dialog (#300)                                                          |
| The assistant's tools and runs        | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-ai-tools.mts`, `… check-ai-runs.mts`, and `… dev-assistant-tools-gate.mts <base-url>` on a fake-provider dev server — tools, refusals, split, one step per run, hands off, presets, breakers (#310)   |
| The assistant's panel and hints       | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-assistant-hints.mts`, `… dev-assistant-panel-gate.mts <base-url>` (and `--off`) and `… dev-assistant-presets.mts <base-url> --fake` — hints, follow-ups, Tab (#366), the panel's strip of tabs (#353) |
| The image upload dialogs              | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-upload-limits-gate.mts <base-url>` — a 13 MB file in the image block, montage, logo and sponsor dialogs is refused in the route's words with no request; a wrong type too (#368)                        |
| The AI budget / pricing module        | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-ai-budget.mts` — the month's arithmetic, grants and their refusals, cache-rate pricing, dated/estimated/unknown ids, run spend, the daily rollup, UTC boundaries; own rows only (#307)                |
| Discussion storage / module           | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-member-name.mts` and `… scripts/check-comments-module.mts` (+ `check-report-moderation.mts`) — name rules, refusals, read shapes, reports, removal policies, avatars; own rows only (#299)            |
| The reports inbox / moderation        | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-reports-gate.mts <base-url> [shots]` — filters, search, every row action, the counts, keyboard, the discussion settings and both removal confirmations (#302)                                           |
| The reader's discussion thread        | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-discussion-gate.mts <base-url>` — drawer, sheet, posting, deep links, off switch, counts, moderation, tags; run again against a `NEXT_PUBLIC_DEMO_MODE=1` server for the signed-out visitor (#301–#304) |
| The phone reader / long text          | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-mobile-overflow-gate.mts <base-url> [shots]` — nothing passes a 320 or 390px phone at default or largest text, form blanks keep to one line, flipbook and print untouched (aboard #542)                 |
| Reply notifications (bell, email)     | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-notifications-gate.mts <base-url> <dev-log>` — bell, reply email, magic link, both unsubscribe purposes; the bell's keys in `dev-menu-focus-gate.mts`, tokens in `dev-auth-check.mts` (#303)            |
| Sign-in rate limits / client address  | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-client-ip.mts` — which headers count with and without `ORIGIN_AUTH_SECRET`; then `dev-reader-gate.mts <base-url> <dev-log>`                                                                           |
| Issue transfer (export/import)        | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-issue-transfer.mts` and `… scripts/dev-issue-transfer-gate.mts <base-url>` — the round trip, per-use image resolution, library matching, every refusal, cleanup/recovery and the real workflow (#293) |
| Magazine editor toolbar               | `npx tsx --tsconfig scripts/tsconfig.json scripts/prod-editor-toolbar-gate.mts <base-url>` against a **production build** — both positions, page reserve and PDF panel (#259)                                                                                 |
| A block that can render a link        | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-thumb-anchor-gate.mts` — the thumbnail must emit no `<a>` (#166)                                                                                                                                        |
| The default text size                 | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-default-text-size-gate.mts <base-url>` — setting, preview, existing text untouched, new text at the size; assistant and PDF import in `check-ai-tools/plan`, `check-pdf-import` (#25)                   |
| The page's theme decoration / chrome  | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-running-head-gate.mts <base-url>` — the owner's running-head switch across every page surface and the PDF cache key (#269)                                                                              |
| The library shelf or `/archive`       | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-archive-gate.mts <base-url> <dev-log>` — the home cap, the archive's URL state, the sign-in round trip (#192)                                                                                           |
| An admin mutation flow / list refresh | `npx tsx --tsconfig scripts/tsconfig.json scripts/prod-action-refresh-gate.mts <base-url>` against a **production build** (`npm run build` + `next start`) — and that create opens the editor, the draft listed on Back (#198, #276, #296)                    |
| Caught Server Action failures         | `npx tsx --tsconfig scripts/tsconfig.json scripts/dev-stale-action-gate.mts <base-url>` — each site answered like a newer build (404 + `x-nextjs-action-not-found`): inline reload notice, nothing written; a 500 control (#403)                              |
| Discussion drafts across a reload     | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-stale-draft.mts`, then `… dev-stale-draft-gate.mts <base-url>` — a stale failure keeps the comment, reply, edit or report; one reload puts it back once; expired or orphaned drafts dropped (#132)    |
| The editor autosave path / save API   | `node --env-file=.env --import tsx scripts/prod-editor-save-gate.mts` after `npm run build`, local DB only — the build-A editor must keep saving through a cold build B, plus conflicts, validation and Retry (#245)                                          |
| Version history / restore             | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-issue-versions.mts`, then `… dev-version-history-gate.mts <base-url> [shots]` on a local dev server — triggers, prune, restore, routes, images and logos, the History tab (aboard #51)                |
| Page bin (deleted pages)              | `npx tsx --tsconfig scripts/tsconfig.json scripts/check-page-bin.mts`, then `… dev-page-bin-gate.mts <base-url> [shots]` on a local dev server — binning, prune, cascade, images, the Bin tab, restore, undo, conflict (aboard #5)                            |
| Client-transition flows               | `npx tsx --tsconfig scripts/tsconfig.json scripts/prod-transition-stress-gate.mts <base-url>` on a **production build** (`AUTH_URL` = the URL; demo build for discussion) — Create, Sign out, Sign in to join must commit (#335)                              |
| Next.js upgrade / the CSP             | `npx tsx --tsconfig scripts/tsconfig.json scripts/prod-csp-gate.mts <base-url>` against a **production build** — no CSP violation or nonce-less script on any page or transition (#319)                                                                       |
| New pages / inline scripts            | CSP is nonce-based in `src/proxy.ts` — pages must render dynamically; no new inline styles/scripts                                                                                                                                                            |
| Every change                          | `npm run lint`, `npx tsc --noEmit`, `npm run typecheck:scripts`, prettier on touched files, and a production build (plain `npm run build`; see below)                                                                                                         |

The cover overlay gate runs with `npx tsx --tsconfig scripts/tsconfig.json
scripts/dev-cover-overlay-gate.mts [base-url]`. Without a URL it validates the schema and shared
renderers; with a local server it also checks editor controls, undo/redo, autosave, phone sizing,
page turning and PDF generation using a temporary issue/admin and read-only seed image references.
It cleans up its own rows. The existing `dev-fill-page-gate.mts` still covers interior image-only
placements and cover Fill/Fit rendering. Run both for cover composition changes.

The issue-transfer gate creates its own admin, images, sponsor, logo and issue, adopts
every row an import writes and removes all of them; it refuses to run against configured
R2. Its two size cases — a bundle over 10 MB (Next's proxy buffering limit) and one near
a representative upper bound — run against a **production build** with the local S3
substitute, per the header of `scripts/prod-issue-transfer-size.mts`. `next start` will
not boot in production without `R2_*`/`EMAIL_API_KEY`, which is why those gates use the
fake values and the loopback preloader documented in `docs/pdf-import.md`.

The Members responsive gate runs with
`node --env-file=.env --import tsx scripts/dev-members-responsive-gate.mts <base-url>`
against a local server and database. It checks column alignment and control bounds
from 320px to 1920px, the table transition, a constrained content pane, 200% scaling,
sticky headings, compact row expansion and hidden controls, notes popups (hover,
click, touch and keyboard), selection, editing, paging, search and
bulk actions. Screenshots go to `.data/responsive-review`; it removes its own
scratch members and session. Run it after changing the Members layout, including
against a production build to catch CSS ordering differences.

The cover-element gate runs with `npx tsx --tsconfig scripts/tsconfig.json
scripts/dev-cover-elements-gate.mts <base-url>`. It authors two Stories and Details through the
toolbar's Text menu and a Logo beside it, checks references, history, independent
placement/contrast, responsive controls, mobile text sizing, thumbnails, the logo deletion guard
and both PDF themes. It creates and removes its own local issue, admin and logo; it never
changes existing issues. The in-memory companion is
`scripts/check-cover-elements.mts`. The `scripts/check-cover-order-browser.mts <base-url>` gate
covers deleting/recreating headings, pointer and keyboard dragging, shared detail/text ordering,
undo/redo and persistence. `scripts/check-cover-drag-preview.mts <base-url>` verifies live image/panel
displacement, cancellation, drop geometry and cross-anchor previews. Run these after changing cover
elements or their asset paths.

`scripts/check-cover-appearance.mts <base-url>` checks cover decoration defaults, toggle/history (the title rule too, #323),
independent text sizes, autosave, the floating inspector at three widths, desktop/phone readers,
thumbnails and both PDF themes. It uses and removes its own scratch issue.

`scripts/check-cover-panel-shape.mts [base-url]` checks fitted panels (Panel shape → Fit text): each
wrapped line's band against its words and the next line, no rewrap on switching, typing and the
empty placeholder, item overrides, history, reload, desktop/phone readers and both PDF themes.
Run it for changes to cover panels or the markup around cover copy.

`scripts/check-cover-colours.mts <base-url>` checks palette/custom panel colours, chained selected-word
formatting, unaffected neighbouring text, independent appearance inheritance, save/reload, both PDF
themes, thumbnails and phone reflow. Run it for changes to cover appearance or inline formatting.

`scripts/check-cover-fonts.mts` checks cover font schema/renderer and seed invariants
in memory. `scripts/check-cover-fonts-browser.mts <base-url>` covers the three
families, four weight presets, selected-word scope, keyboard menus, clipboard,
undo/redo, autosave and reading/print surfaces.
`scripts/check-cover-font-caret-browser.mts <base-url>` covers font/weight choices
before typing, cursor tracking, pending styles and range formatting;
`scripts/check-cover-right-alignment.mts <base-url>` checks wrapped line endings.
`docs/cover-typography.md` lists the in-memory checks. Run them all for cover typography.

The alignment gate also runs in memory when its URL argument is omitted. Its browser
pass needs `DATABASE_URL` and `AUTH_SECRET` (or `.env.local`); it creates and removes
its own temporary issue and admin. The seed's issue-01 opening editorial is justified,
and issue-05 keeps the deliberate legacy fixture. Validate them through the gate,
never by running the destructive seed.

## Briefing an agent

Hand each subagent:

- The **full issue text verbatim** (freshly fetched — bodies change).
- The **project non-negotiables** (see [CLAUDE.md](../CLAUDE.md) and
  [design-principles.md](design-principles.md)).
- **"Do NOT commit."**
- **"Restore dev DB state"** — `profile.alex@proton.me` (admin) +
  `member@example.com`, both subscribed.
- **"No docker CLI"** in this environment — test the DB directly; the container
  is usually already running.
- **"Send report via SendMessage to main before finishing"** — per-item status,
  file-by-file summary, verification results, deviations with reasons.

## Environment gotchas

- Use `pkill -f "next dev"` to stop the dev server — `kill %1` silently fails in
  this (fish) shell. Run it as a **standalone** command: inside a compound
  command the pattern matches your own shell's command line and kills it
  (exit 144).
- Wipe `.next` after switching branches. Never run two dev servers in one
  checkout. If `rm -rf .next` reports "Directory not empty", a dev server is
  still writing to it.
- A production build needs only the `NEXT_PUBLIC_*` branding vars — **no
  secrets, no dummies**; plain `npm run build` works. `next build` evaluates
  server modules, but `src/lib/env.ts` validates the runtime secrets
  (`DATABASE_URL`, `AUTH_SECRET`, `R2_*`, `EMAIL_*`) **lazily** on first access,
  and nothing on the build-eval import graph reads a runtime field at module top
  level, so the build never touches them (issue #67). The fail-fast guarantee
  still holds at runtime: a misconfigured production deploy throws loudly at boot
  (the instrumentation Sentry env read) and no later than the first
  `/api/health` hit, which forces the full runtime parse. **Don't reintroduce the
  build-time requirement:** reading a runtime env field at module top level (on
  the build-eval graph) makes `next build` demand that secret again — CI builds
  with no runtime secrets set precisely to catch that (the CI workflow is updated
  in this same PR).
- **`npx tsc --noEmit` does not see the gate scripts.** The root include is
  `**/*.ts`, which does not match `.mts`, so every `scripts/*.mts` file was
  invisible to the type-check until #174. They are their own tsc project now —
  `npm run typecheck:scripts` (`scripts/tsconfig.json`) — because they need
  `allowImportingTsExtensions` (several import `../src/lib/*.ts` by full path,
  which is how tsx resolves them), which the app config must not carry. (The
  other historical difference, `jsx: react-jsx`, stopped being one when Next 16
  set the app config to the same value.) Run both checks; CI does.
- **Worktrees** (the parallel variant): copy `.env` in (the file is `.env`, not
  `.env.local`); `cp -al /home/riv/Projects/octavo/node_modules node_modules`
  (Turbopack rejects a `node_modules` symlink that points outside the tree);
  `mkdir -p .data && ln -s <main checkout>/.data/uploads .data/uploads` so
  local images resolve (remove that symlink before `npm run build` — Next
  refuses a symlink that points out of the project root, put it back after);
  run the dev server on its own port. `AUTH_URL` names
  port 3000, so a magic link signs in on the wrong server — mint a `sessions`
  row and set the `authjs.session-token` cookie instead (the pattern in
  `scripts/dev-dialog-a11y-gate.mts`). A branch carrying a migration gets its
  own database copy (`pg_dump | psql`), never the shared dev DB.
- Never _install_ Playwright browsers — Chromium is already installed locally,
  and _using_ it for headless verification is fine.
- The seed **wipes all issues** (it refuses when published issues exist unless
  `--force`) — don't run it against a dev DB holding real authored content;
  validate seed changes in-memory via `buildIssues` instead.

## Architecture facts that keep biting

- Content is **v3** (Tiptap JSON body text). The v1/v2 string fallback is
  permanent; `npm run db:migrate-content` exists for any DB that ever held
  pre-v3 strings.
- The readers lazy-load per viewport via `ReaderMount` (used by `/read` and the
  admin preview).
- Layout themes live in `src/features/blocks/themes/` behind a registry; the
  brand palette is env-selectable (`NEXT_PUBLIC_BRAND`). Adding either is a
  module/CSS-block + registry entry — no conditional edits.
- **Admin list refreshes once wedged in production builds** (#198): the React
  canary Next 15.5 vendored had a lost-wakeup race that intermittently left
  the re-render after a server action's revalidation suspended forever under
  `next start` — fixed upstream and vendored from Next 16.2, which the app now
  runs (#201, which also removed the temporary `nudgeActionCommit()` rescuer).
  The production gate above stays as the permanent regression detector: run it
  for any admin mutation flow, always against a production build — the bug
  class is invisible under `next dev`.
