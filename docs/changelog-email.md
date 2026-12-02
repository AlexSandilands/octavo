# Changelog email generator

This repo-local tool turns the changes since the latest `v*` release tag into an editable,
email-ready HTML preview in the Octavo house style. It reads Git only: there is no database,
dev server or GitHub login involved.

## Usage

```sh
npm run changelog
```

The command writes two files under `.data/` and opens the preview in the default browser:

- `changelog-notes-<from>-to-<to>.md` — the **highlights**, the client-facing part of the
  email. The first run drafts it with one headline per user-facing pull request and the
  commits inside each as a comment. Rewrite each headline as one plain sentence, say beneath
  it what the change means for readers or the editor, delete anything not worth a mention,
  then run the command again. The file is kept between runs, so the prose survives new
  commits landing on `main`.
- `changelog-email-<from>-to-<to>.html` — the preview. The email opens with the date and a
  short stat strip (features, fixes, days since the last update), then the highlights in
  numbered groups, then **Every change in detail**: one entry per pull request with the
  smaller steps inside it, for anyone who wants the full list. Untick _Include the detailed
  list_ in the toolbar to send the highlights alone. Click into the preview to adjust wording
  before copying.

Notes file format: a `Subject: …` line above the first heading is the email's subject. The
draft fills it with `Octavo Update: <Month Year>`; replace that with a short summary of the
biggest highlights, e.g. `Subject: Octavo Update: A Page Bin and Custom Bullets`. A bare
summary gets the `Octavo Update: ` prefix added (it follows `--product`), and `--subject`
overrides the line for one run. Notes without the line fall back to the month and year.
`# Heading` starts a section (any title; the draft uses _New features_ and
_Fixes and improvements_), `## Headline` starts a highlight, the lines beneath are its prose
(blank line for a new paragraph, `**bold**` for emphasis), and `<!-- -->` comments are ignored.
A line `![caption](shots/thread.jpg)` adds a screenshot beneath the highlight's prose, its path
relative to the notes file; `![caption|240](shots/phone.jpg)` shows it at 240px instead of the
full 480. Screenshots are embedded in the HTML, so they travel with the copied email. Keep them
small: JPEGs about 960px wide (twice the shown width) come to 30–70 KB each.

The preview shows the subject in a **Subject line** box above the email, with a **Copy
subject** button for Proton's subject field. The box is not part of the email, so it never
goes into the pasted body; editing it there updates the Proton links for this preview only
(the notes file keeps its line).

Use **Copy email & open Proton** to put the rich HTML on the clipboard and open a Proton Mail
composer with the subject filled in. Paste into the message body with Ctrl+V or Cmd+V, add the
recipients and send. Proton must be in rich-text mode for the formatting to remain visible.
Embedded screenshots paste with the rest; send yourself a test first to check that they arrived.

Useful options:

```sh
# Choose an older release or another end ref.
npm run changelog -- --from v2026.08.21 --to main

# Keep the highlights somewhere else, e.g. to reuse a draft.
npm run changelog -- --notes /tmp/september-notes.md

# Customise the email identity, headline and subject ("<product> Update: " is added).
npm run changelog -- --product "On the Terrain" --title "The latest improvements" \
  --subject "Faster imports"

# Include repository-only changes, choose an output path, or skip opening a browser.
npm run changelog -- --include-internal --out /tmp/update.html --no-open
```

Run `npm run changelog -- --help` for every option. Pull request links are added when the
`origin` remote is a GitHub repository; the email still renders without them. The detailed
list skips commits that only mean something to developers (refactors, review rounds, file
names); the preview is editable if one slips through.
