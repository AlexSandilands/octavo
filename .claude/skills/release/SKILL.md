---
name: release
description: Prepare the next production release of the members' site. Checks main's CI and the demo, gathers deploy notes (migrations, env vars, RENDER_VERSION), writes the GitHub release text for the user to sign off, takes a pre-release backup of the production database, creates a draft release on a fixed commit, then, once the user has published it, checks the deploy and hands over to the changelog skill for the client email. Use when asked to cut, prepare, draft or ship a release, "what would go in the next release", or to deploy to production.
---

# Release: ship main to the members' site

Production deploys from a `v*` **tag**; publishing a GitHub Release creates the tag and fires the
`Deploy to production` Action (`.github/workflows/deploy-production.yml`), which refuses a tag not on
`main` and runs `railway up` on the tagged commit. Migrations run on deploy. The demo
(`demo.octavo.dev`) already runs `main`, so it is the smoke test. Background:
`docs/infrastructure.md#release-workflow`.

This skill does everything around the publish. **The user publishes**; the skill never pushes a tag,
never publishes or edits a published release.

## The release

- **Tag:** `vYYYY.MM.DD`, today's date in New Zealand (`TZ=Pacific/Auckland date +v%Y.%m.%d`). If that
  tag exists already, ask (a second release that day takes `.2`, e.g. `v2026.12.12.2`).
- **Title:** a short plain name for the biggest changes, not the tag ("Bullets and the Bin",
  "Richer text and version history").
- **Body**, in this shape (the last two releases follow it):

  ```markdown
  ## Highlights
  * **Page bin** — a page deleted with something on it goes to the editor's new **Bin** tab, where it can be previewed and restored.
  * **Touch** — on a phone or tablet, hold a page in the editor's page rail to drag it.

  ## Deploy notes
  * Two additive migrations (`deleted_pages`, `bullets`). No new environment variables.
  * `RENDER_VERSION` 26 → 27: each issue's PDF is rebuilt on its first download.

  ## What's Changed
  <GitHub's generated list of pull requests>

  **Full Changelog**: https://github.com/<owner>/<repo>/compare/<last>...<tag>
  ```

  The GitHub release is the owner's and landlord's record, so it may name features the way the admin
  does (tabs, settings pages) but not files, components or PR numbers. The client email is written
  separately by the `changelog` skill, in plainer words.

## Steps

1. **Find the last release** and any draft already waiting:

   ```sh
   gh release list --limit 10 --json tagName,name,isDraft,isLatest,publishedAt
   ```

   The last release is the newest published `v*`. If a draft exists, show it and ask whether to update
   it (`gh release edit <tag> --notes-file … --title …`) rather than make another.

2. **Check CI on main.** The draft targets the commit `main` is at now, so check that commit:

   ```sh
   git fetch origin main --tags && git rev-parse origin/main
   gh run list --workflow CI --branch main --commit "$(git rev-parse origin/main)" \
     --json status,conclusion,databaseId,url
   ```

   `--commit` needs the full sha. Keep it for step 9.
   - `completed` + `success`: carry on.
   - `failure` or any other finished conclusion: stop, name the failed step
     (`gh run view <id> --log-failed | tail -40`) and ask. Don't draft on red unless told to.
   - `cancelled`: a newer push superseded it; fetch again and check the new commit. If `main` didn't
     move, ask whether to `gh run rerun <id>`.
   - Queued, running or no run yet: say so, carry on with the notes, check again in step 9.

   If there is nothing since the last tag (`git log --oneline <last>..origin/main` empty), say so and stop.

3. **Check the demo is running that commit.** Every merge redeploys the demo, so a failed demo deploy
   (a migration that broke, a build that didn't start) is the warning sign before prod:
   - `curl -s https://demo.octavo.dev/api/health` → `{"status":"ok"}`.
   - Railway MCP: `list-deployments` for the demo's app service (find it with `list-projects`) — the
     newest deployment is `SUCCESS` and its commit is the one from step 2. If it is older or failed,
     stop and ask; prod would be the first place that commit's migrations run.
   - Remind the user to click through the demo themselves for anything visual in this release. The
     demo does **not** exercise the member sign-in gate, the `/signin?next=` redirect or the publish
     email (demo mode), so if any PR touched those, say it should be checked locally first.

4. **List what merged since** (titles are conventional commits; bodies say what changed and why):

   ```sh
   gh pr list --state merged --base main \
     --search "merged:>$(gh release view <last> --json publishedAt -q .publishedAt)" \
     --limit 200 --json number,title,body,mergeCommit
   ```

   Drop any whose merge commit isn't in `<last>..origin/main` (a PR merged after the last tag was cut
   but before it was published is already out).

5. **Gather the deploy notes.** These are what the landlord needs to know on the day:

   ```sh
   git diff --stat <last>..origin/main -- drizzle/            # migrations
   git diff <last>..origin/main -- .env.example src/lib/env.ts  # env vars
   git diff <last>..origin/main -- 'src/app/api/issues/[number]/pdf/route.ts' | grep RENDER_VERSION
   git diff --stat <last>..origin/main -- railway.json nixpacks.toml package.json .github/workflows/
   ```

   - **Migrations:** read each new `drizzle/*.sql`. Say how many, what they add, and whether any is
     not additive (drops, renames, `NOT NULL` on existing data, rewrites of rows). A non-additive one
     means a code rollback can't undo it: name it in the notes and in step 7.
   - **Environment variables:** a new **required** variable must be set on the production service
     *before* publishing, or the app refuses to boot (`src/lib/env.ts`). A new `NEXT_PUBLIC_*` is
     build-time. List each with what it's for; check with the user that prod has it (Railway MCP
     `list-variables` on prod, names only — never print values).
   - **`RENDER_VERSION`** bumped: cached PDFs rebuild on first download.
   - **Anything the PR bodies or `docs/infrastructure.md` changes call out for rollout** — e.g. open
     editor tabs to save and close first (#245), a Cloudflare rule, a setting to turn on, a dependency
     needing Chromium. Grep the PR bodies for "deploy", "migration", "rollout", "env", "before".
   - Nothing of the kind: "No migrations. No new environment variables."

6. **Get What's Changed** from GitHub, always passing the previous tag:

   ```sh
   gh api repos/{owner}/{repo}/releases/generate-notes -f tag_name=<tag> \
     -f target_commitish="$(git rev-parse origin/main)" -f previous_tag_name=<last> -q .body
   ```

   Keep its lines and the `**Full Changelog**` line as GitHub wrote them.

7. **Draft the Highlights:** one `* **Name** — sentence.` bullet per change an editor or member would
   notice, biggest first, related PRs folded together. Leave out refactors, CI, docs, tests, gate
   scripts and dependency bumps. A release with nothing visible gets one line ("Fixes and upkeep;
   nothing new to try."). Then suggest the title.

8. **Show the user** the tag, title and whole body exactly as it will be published, plus:
   - CI: "passed on `<short sha>`" or still running; demo: deployed and healthy, or not.
   - **Before you publish** — only the lines that apply: env vars to set on prod first, editor tabs to
     close, a non-additive migration and what rollback means for it, anything from step 5.
   - That approving also means taking the production database backup in step 9.

   Ask for changes. Create nothing until they approve.

9. **Back up and create the draft.**
   - Fetch again; if `origin/main` moved, re-run steps 2–6 for the new commit (or ask whether to
     release the approved commit as is). If CI wasn't a pass in step 2, check again now; go on only on
     `success` or the user's say-so.
   - **Backup:** production Postgres has no public URL, so use Railway MCP `create-service-backup` on
     the production Postgres service (project "On The Terrain"), named `pre-<tag>`. Manual backups
     don't expire. Note its id. Never add a TCP proxy or public URL to reach the database.
   - **Note the rollback target:** Railway MCP `list-deployments` on the production app service — the
     current `SUCCESS` deployment's id is what a rollback redeploys.
   - Create the draft on the **fixed commit**, so `main` moving doesn't change what ships:

     ```sh
     gh release create <tag> --draft --target <full sha> --title "<title>" --notes-file <scratchpad file>
     ```

10. **Hand over** the draft's URL (`gh release view <tag> --json url -q .url`) with the backup id and
    rollback target, and what's left: do anything from the **Before you publish** list, read the draft,
    tick **Set as the latest release**, **Publish release**. Ask them to say when it's published.

11. **After they publish, check the deploy:**

    ```sh
    gh run list --workflow "Deploy to production" --limit 1 --json status,conclusion,headSha,url
    ```

    Wait for it to finish (`gh run watch <id> --exit-status`, in the background), then:
    - The run's `headSha` is the target commit and it passed. If it failed, show
      `gh run view <id> --log-failed | tail -60` and stop; prod is still on the old deployment.
    - Railway MCP: the new production deployment is `SUCCESS`; its deploy logs show the migrations
      applied (`get-logs`, deployment logs, look for the pre-deploy `db:migrate` output).
    - `curl -s https://<members' domain>/api/health` → `{"status":"ok"}`. Get the domain from
      Railway MCP `list-domains` on the production app service; don't write it into the repo or the
      release (the repo is public).
    - Ask the user to sign in on the members' site and open the latest issue.

    Rollback, if needed: re-run the Action on the previous tag, or redeploy the noted deployment from
    the Railway dashboard. A migration doesn't roll back: fix forward with a new tag.

12. **The client email.** Run the `changelog` skill with `--from <last> --to <tag>` (the new tag
    now exists, so the default range would be empty), so the user can review the highlights, pick a
    subject and send it through Proton. The GitHub Highlights are a good start for its entries, but
    follow that skill's rules for the wording.

## Rules

- Never publish a release, push a tag, or edit a published release: publishing deploys to members.
- Never create the draft on a commit whose CI failed, was cancelled or hasn't finished, or that the
  demo hasn't deployed, unless the user says to go ahead.
- Always `--draft --target <full sha>`; never `--target main`.
- Take the backup before the draft, every release, even with no migrations.
- Never print secret values from Railway; names only.
- What's Changed is GitHub's text; the Highlights and Deploy notes are where the wording is yours.
