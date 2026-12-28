"use client";

import { coverSources } from "@/lib/cover-elements";
import { hasCoverLayout } from "@/lib/cover-order";
import { CoverElementView } from "@/features/blocks/cover-element-view";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/icons";
import type { SiteSettings } from "@/lib/branding";
import type { Block, IssueContent } from "@/lib/blocks";
import type { DiscussionInfo } from "@/lib/discussion-thread";
import type { ImageMap, ResolvedImage } from "@/lib/images";
import type { SponsorMap } from "@/lib/sponsors";
import {
  FOOTER_ROW_CLASS,
  LOCKUP_ALIGN,
  FooterWordmark,
  footerTextStyle,
} from "@/features/blocks/page-footer";
import { DiscussionButton } from "@/features/discussion/discussion-button";
import { DiscussionSheet } from "@/features/discussion/discussion-sheet";
import {
  capitalise,
  pageIndex,
  pageName,
  type ReaderPages,
} from "@/features/discussion/page-tags";
import { useDiscussion } from "@/features/discussion/use-discussion";
import { headingDomId, MobileBlock } from "./mobile-block";
import { MobileCover } from "./mobile-cover";
import { breakHeight, readerSections } from "./mobile-sections";
import { pageDomId, pageSection, useCurrentPages } from "./use-current-pages";
import { useIssuePdf } from "./use-issue-pdf";

// Header height, shared with the front cover's min-height below (#235).
const HEADER_HEIGHT = 52;

// Mobile reader: the whole issue as one flowing column (also the accessibility
// fallback). Same block data as the flipbook, presented single-column. The
// chrome lives here — header, text-size control, contents drawer, the closing
// wordmark; the per-block rendering is mobile-block.tsx.
export function MobileReader({
  content,
  issueNo,
  logo,
  settings,
  images,
  sponsors,
  discussion = null,
}: {
  content: IssueContent;
  issueNo: number;
  /** The issue's footer mark (issue #97), or null for no closing wordmark. */
  logo: ResolvedImage | null;
  /** The magazine's effective branding + footer appearance (issue #105). */
  settings: SiteSettings;
  images: ImageMap;
  sponsors: SponsorMap;
  /** The issue's discussion (issue #301), or null where there is none. */
  discussion?: DiscussionInfo | null;
}) {
  const [m, setM] = useState(19);
  const talk = useDiscussion(discussion);
  // Unconditional — hooks always are. Whether the button that uses it renders
  // is the owner's call (issue #162); see the header below.
  const pdf = useIssuePdf(issueNo);
  const [drawer, setDrawer] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  // Contents drawer a11y (WCAG 2.1.2 / 2.4.3): on open, move focus into the
  // drawer; close on Escape; on close, return focus to the trigger button so
  // keyboard/screen-reader users aren't stranded at the top of the document.
  useEffect(() => {
    if (!drawer) return;
    const opener = menuBtnRef.current;
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      // Only restore focus if it was lost with the drawer (fell back to body) —
      // a TOC jump has already focused the target heading and must keep it.
      if (document.activeElement === document.body) opener?.focus();
    };
  }, [drawer]);

  // Scrolls to a heading or a page's section and focuses it, so screen-reader
  // and keyboard users land where the page did.
  const land = (el: HTMLElement | null) => {
    if (!el) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    el.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
    el.focus({ preventScroll: true });
  };

  // Jump to a heading from the contents drawer. Headings carry ids derived
  // from their block id (see MobileBlock).
  const goToHeading = (blockId: string) => {
    setDrawer(false);
    land(document.getElementById(headingDomId(blockId)));
  };

  // The discussion's view of the pages (#304): the section being read, frozen
  // while the sheet is up (and untracked with no discussion). A chip closes
  // the sheet first; the landing waits for it to go — the column unlocked,
  // focus handed back to its button — and a frame more, for the browser to
  // finish restoring the scroll of the history entry the close went back to.
  const open = useCurrentPages(!talk || talk.open, m);
  const index = useMemo(() => pageIndex(content.pages), [content.pages]);
  const landing = useRef<string | null>(null);
  const readerPages: ReaderPages = {
    open,
    ...index,
    go: (pageId) => {
      landing.current = pageId;
      talk?.hide();
    },
  };
  useEffect(() => {
    const pageId = landing.current;
    if (talk?.open || !pageId) return;
    landing.current = null;
    const frame = requestAnimationFrame(() =>
      land(pageSection(content.pages, pageId)),
    );
    return () => cancelAnimationFrame(frame);
  }, [talk?.open, content.pages]);

  const sections = readerSections(content.pages);
  const sources = coverSources(content.pages);
  const blocks: Block[] = sections.flatMap((s) => s.blocks);
  const headings = blocks.filter(
    (b): b is Extract<Block, { type: "heading" }> =>
      b.type === "heading" &&
      b.title.trim() !== "" &&
      (b.level ?? "main") !== "paragraph",
  );

  // Long unbroken text (a web address, a big heading) wraps rather than widening
  // the page, and the clip keeps anything else from letting it slide sideways.
  return (
    <div className="bg-page relative flex min-h-screen flex-col overflow-x-clip [overflow-wrap:anywhere]">
      <header
        style={{ height: HEADER_HEIGHT }}
        className="border-line-soft bg-page flex flex-none items-center justify-between border-b px-4"
      >
        <div className="flex items-center">
          <button
            ref={menuBtnRef}
            onClick={() => setDrawer(true)}
            className="text-ink flex h-10 w-10 items-center justify-center rounded-[9px]"
            aria-label="Contents"
          >
            <Icon name="menu" size={22} />
          </button>
          {/* Dropped entirely when the owner has switched downloads off (issue
              #162). The menu button is left alone in this div — the header's
              justify-between keeps the title centred either way. */}
          {settings.pdfDownloads && (
            <button
              onClick={pdf.download}
              disabled={pdf.state === "loading"}
              className="text-ink flex h-10 w-10 items-center justify-center rounded-[9px] disabled:cursor-default"
              aria-label={
                pdf.state === "loading"
                  ? "Preparing PDF…"
                  : pdf.state === "error"
                    ? "PDF failed — tap to retry"
                    : "Download PDF"
              }
            >
              {pdf.state === "loading" ? (
                <span
                  aria-hidden="true"
                  className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-current border-t-transparent opacity-70"
                />
              ) : (
                <Icon
                  name="download"
                  size={20}
                  className={pdf.state === "error" ? "text-alert" : undefined}
                />
              )}
            </button>
          )}
        </div>
        <span className="text-ink font-serif text-[17px] tracking-[0.02em]">
          {settings.name}
        </span>
        <div className="border-line bg-chip-soft flex items-center overflow-hidden rounded-full border">
          <button
            onClick={() => setM((v) => Math.max(16, v - 2))}
            className="text-ink flex h-10 w-10 items-center justify-center font-sans text-sm font-medium"
            aria-label="Smaller text"
          >
            A−
          </button>
          <div className="bg-hair h-5 w-px" />
          <button
            onClick={() => setM((v) => Math.min(26, v + 2))}
            className="text-ink flex h-10 w-10 items-center justify-center font-sans text-lg font-semibold"
            aria-label="Larger text"
          >
            A+
          </button>
        </div>
      </header>

      {/* Room at the foot for the discussion button, so it never sits over
          the issue's last lines. */}
      <article className={`flex-1 ${talk ? "pb-24" : "pb-10"}`}>
        {sections.map((s, i) => {
          // The front cover fills what's left of the viewport under the header
          // (and grows past it rather than clipping); other covers keep their
          // content height.
          const front = i === 0 && s.cover;
          const body = s.blocks.map((b) => (
            <MobileBlock
              key={b.id}
              block={b}
              m={m}
              images={images}
              sponsors={sponsors}
              cover={s.cover}
            />
          ));
          const name = pageName(index, s.id);
          // The page number, so a member can tag the page they are on. The
          // cover has none, as in print.
          const folio = name && name !== "the cover" ? capitalise(name) : null;
          const closes = i === sections.length - 1 || sections[i + 1]?.divided;
          return (
            <Fragment key={s.id}>
              {/* The page break: a band of canvas between two sheets of page. A
                  sibling of the section, not its first child, so it sits flush
                  against the page above whatever padding the page below has. */}
              {s.divided && (
                <div
                  aria-hidden
                  className="bg-canvas shadow-[inset_0_2px_3px_rgba(40,36,28,0.08)]"
                  style={{ height: breakHeight(m) }}
                />
              )}
              {/* The page, as a chip lands on it (#304): named for its number
                  only while there is a discussion to send anyone here. */}
              <div
                id={pageDomId(s.id)}
                data-reader-page={s.id}
                {...(talk && {
                  role: "group",
                  "aria-label": name ? capitalise(name) : undefined,
                  tabIndex: -1,
                })}
                className="focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2"
              >
                {s.cover && (s.filled || hasCoverLayout(s)) ? (
                  <MobileCover
                    page={s}
                    sources={sources}
                    issueNo={issueNo}
                    images={images}
                    sponsors={sponsors}
                    m={m}
                    minHeight={
                      front ? `calc(100dvh - ${HEADER_HEIGHT}px)` : "100dvh"
                    }
                  />
                ) : (
                  <section
                    style={
                      front
                        ? { minHeight: `calc(100dvh - ${HEADER_HEIGHT}px)` }
                        : undefined
                    }
                    // The space under the break is the next page's own top padding;
                    // a page owned by a photo has none, so the photo runs from the
                    // break above it to the one below.
                    className={[
                      "px-5",
                      !s.filled && !s.cover && (i === 0 || s.divided) && "pt-6",
                      // A numbered page's folio supplies its closing space.
                      !s.filled && !folio && closes && "pb-8",
                      s.cover && "py-8 text-center",
                      front && "flex flex-col justify-center",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {/* One flex child, so centring the cover leaves the blocks' own
                    collapsed margins alone. */}
                    {front ? <div>{body}</div> : body}
                    {s.coverElements?.map((element) => (
                      <div className="my-6" key={element.id}>
                        <CoverElementView
                          element={element}
                          sources={sources}
                          issueNo={issueNo}
                          images={images}
                        />
                      </div>
                    ))}
                  </section>
                )}
                {/* Scales with the text size. Hidden from screen readers,
                    which hear it on the page's group while discussion is on. */}
                {folio && (
                  <div
                    aria-hidden
                    style={{ fontSize: m * 0.65 }}
                    className={`${FOOTER_ROW_CLASS} justify-end px-5 ${closes ? "pt-4 pb-5" : "py-3"}`}
                  >
                    {folio}
                  </div>
                )}
              </div>
            </Fragment>
          );
        })}

        {/* This reader has no pages, so it has no running footer to carry the
            mark. It closes with it once instead — the same lockup the printed
            page uses, minus the page number. Nothing renders when the issue has
            no logo, so an issue without one ends exactly as it did before. */}
        {logo && (
          <div
            style={footerTextStyle(settings.footer.textSize)}
            className={`mt-8 px-5 ${FOOTER_ROW_CLASS} ${LOCKUP_ALIGN[settings.footer.align]}`}
          >
            <FooterWordmark
              logo={logo}
              org={settings.org}
              markSize={settings.footer.markSize}
            />
          </div>
        )}
      </article>

      {talk && !drawer && <DiscussionButton floating onOpen={talk.show} />}
      {talk?.open && <DiscussionSheet talk={talk} pages={readerPages} />}

      {drawer && (
        <>
          <div
            className="absolute inset-0 bg-[rgba(32,32,28,0.32)]"
            onClick={() => setDrawer(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="In this issue"
            className="bg-card absolute top-0 bottom-0 left-0 flex w-[250px] flex-col py-6 shadow-[8px_0_30px_rgba(0,0,0,0.2)]"
          >
            <div className="flex items-center justify-between px-5">
              <span className="text-accent font-sans text-[11px] font-semibold tracking-[0.2em] uppercase">
                In this issue
              </span>
              <button
                ref={closeBtnRef}
                onClick={() => setDrawer(false)}
                className="text-muted"
                aria-label="Close"
              >
                <Icon name="close" size={20} strokeWidth={1.7} />
              </button>
            </div>
            <div className="bg-line mx-5 my-4 h-px" />
            <Link
              href="/"
              className="text-muted flex items-center gap-1.5 px-5 pb-3 font-sans text-[14px] font-medium"
            >
              <Icon name="chevronLeft" size={16} />
              Library
            </Link>
            {headings.map((h) => (
              <button
                key={h.id}
                onClick={() => goToHeading(h.id)}
                className="text-accent px-5 py-2.5 text-left font-serif text-[19px]"
              >
                {h.title}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
