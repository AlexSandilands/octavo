import type { ReactNode } from "react";

// Single line-icon set (outline, currentColor) used across the app.
const ICONS: Record<string, ReactNode> = {
  chevronLeft: <path d="M15 5l-7 7 7 7" />,
  chevronRight: <path d="M9 5l7 7-7 7" />,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  arrowRight: <path d="M5 12h13m0 0l-5-5m5 5l-5 5" />,
  menu: <path d="M4 6h16M4 12h16M4 18h10" />,
  download: <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" />,
  upload: <path d="M12 15V4m0 0L8 8m4-4l4 4M5 19h14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12l5 5 9-11" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M4 7l8 6 8-6" />
    </>
  ),
  // A clock face — the editor's version history (aboard #51).
  history: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l2.5 2.5" />
    </>
  ),
  refresh: <path d="M20 11a8 8 0 10-2.3 5.6M20 11V5m0 6h-6" />,
  undo: <path d="M9 8l-4 4 4 4M5 12h8.5a4.5 4.5 0 010 9H11" />,
  redo: <path d="M15 8l4 4-4 4M19 12h-8.5a4.5 4.5 0 000 9H13" />,
  zoom: (
    <path d="M4 9V5a1 1 0 011-1h4M20 9V5a1 1 0 00-1-1h-4M4 15v4a1 1 0 001 1h4M20 15v4a1 1 0 01-1 1h-4" />
  ),
  reader: <path d="M5 6h14M5 10h14M5 14h9M5 18h12" />,
  arrowUp: <path d="M6 15l6-6 6 6" />,
  arrowDown: <path d="M6 9l6 6 6-6" />,
  flag: <path d="M5 21V4m0 0h12l-2.5 4.5L17 13H5" />,
  // A speech bubble — the reader's discussion (issue #301).
  comment: (
    <path d="M5 5h14a1 1 0 011 1v9a1 1 0 01-1 1h-8l-4 3.5V16H5a1 1 0 01-1-1V6a1 1 0 011-1z" />
  ),
  // The library's reply notifications (issue #303).
  bell: (
    <path d="M18 16v-5a6 6 0 10-12 0v5l-1.5 2h15L18 16zM10 20.5a2.2 2.2 0 004 0" />
  ),
  // A funnel: the discussion's filter and sort panel.
  filter: <path d="M4 5h16l-6 7.5V18l-4 2v-7.5z" />,
  trash: <path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12" />,
  pencil: <path d="M4 20h4L18.5 9.5a2 2 0 00-3-3L5 17v3zM14 7l3 3" />,
  users: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19a5.5 5.5 0 0111 0M16 7a3 3 0 010 6M18.5 19a5.5 5.5 0 00-3-4.9" />
    </>
  ),
  grid: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1" />
      <rect x="13" y="4" width="7" height="7" rx="1" />
      <rect x="4" y="13" width="7" height="7" rx="1" />
      <rect x="13" y="13" width="7" height="7" rx="1" />
    </>
  ),
  // Solid, not outlined: at the sizes this is used (a 30px play disc, an 11px
  // run-in mark on the printed link) a hollow triangle reads as a shape rather
  // than a play button. Every other icon here is a stroke, so it fills with
  // currentColor and cancels the shared stroke explicitly.
  play: <path d="M8 5.5l10 6.5-10 6.5z" fill="currentColor" stroke="none" />,
  banner: (
    <>
      <path d="M4 7h16v10H4z" />
      <path d="M4 11h16" />
    </>
  ),
  heading: <path d="M6 4v16M18 4v16M6 12h12" />,
  layerUp: (
    <>
      <path d="M9 8V5.5A1.5 1.5 0 0110.5 4h8A1.5 1.5 0 0120 5.5v8a1.5 1.5 0 01-1.5 1.5H16" />
      <rect
        x="4"
        y="9"
        width="11"
        height="11"
        rx="1.5"
        fill="currentColor"
        stroke="none"
      />
    </>
  ),
  layerDown: (
    <>
      <rect
        x="4"
        y="4"
        width="11"
        height="11"
        rx="1.5"
        fill="currentColor"
        stroke="none"
      />
      <path d="M9 15v3.5a1.5 1.5 0 001.5 1.5h8a1.5 1.5 0 001.5-1.5v-8A1.5 1.5 0 0018.5 9H15" />
    </>
  ),
  // A cover item fixed to the grid, and one set free of it (aboard #324).
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 018 0v3" />
    </>
  ),
  unlock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 017.5-1.9" />
    </>
  ),
  grip: (
    <>
      <circle cx="9" cy="6" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="6" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="12" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="18" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="18" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="8.5" cy="10" r="1.5" />
      <path d="M21 16l-5-5L5 19" />
    </>
  ),
  wrapLeft: (
    <>
      <rect x="3" y="4.5" width="8" height="7" rx="1" />
      <path d="M13 6h8M13 10h8M3 15h18M3 19h18" />
    </>
  ),
  wrapRight: (
    <>
      <rect x="13" y="4.5" width="8" height="7" rx="1" />
      <path d="M3 6h8M3 10h8M3 15h18M3 19h18" />
    </>
  ),
  breakText: (
    <>
      <rect x="3" y="4.5" width="18" height="7" rx="1" />
      <path d="M3 15h18M3 19h18" />
    </>
  ),
  // The placement family above shows a picture against text lines; this one has
  // no lines left — the picture is the page.
  fillPage: (
    <>
      <rect x="3" y="3.5" width="18" height="17" rx="1" />
      <path d="M3 15.5l5-4 3.5 2.8L15 11l6 5" />
    </>
  ),
  // The whole photo inside the page, bars above and below.
  fitPage: (
    <>
      <rect x="3" y="3.5" width="18" height="17" rx="1" />
      <rect x="3" y="8.5" width="18" height="7" />
    </>
  ),
  // A dashed selection box with a tick, and the same box emptied.
  selectAll: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" strokeDasharray="3 2.5" />
      <path d="M8.5 12.5l2.5 2.5 5-5.5" />
    </>
  ),
  selectNone: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" strokeDasharray="3 2.5" />
      <path d="M9 12h6" />
    </>
  ),
  doc: (
    <>
      <path d="M6 3h9l3 3v15H6z" />
      <path d="M9 8h6M9 12h6M9 16h4" />
    </>
  ),
  // A page with content arriving from the left: the editor's PDF import tool.
  importFile: (
    <>
      <path d="M9 3h6l4 4v14H9" />
      <path d="M9 3v6M3 12h9m0 0l-3-3m3 3l-3 3" />
    </>
  ),
  // A large and a small four-point star: the editor's assistant (#309).
  sparkle: (
    <>
      <path d="M10 3.5l1.7 4.8 4.8 1.7-4.8 1.7L10 16.5l-1.7-4.8L3.5 10l4.8-1.7z" />
      <path d="M17.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
    </>
  ),
  send: <path d="M12 19V5m0 0l-6 6m6-6l6 6" />,
  stop: (
    <rect
      x="7"
      y="7"
      width="10"
      height="10"
      rx="1.5"
      fill="currentColor"
      stroke="none"
    />
  ),
  // A cut with the halves pushed apart: split a detected text region.
  split: <path d="M12 4v16M5 8l3 4-3 4M19 8l-3 4 3 4" />,
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.4 9.4a2.6 2.6 0 114.3 2c-.9.7-1.7 1.2-1.7 2.4" />
      <path d="M12 17h.01" />
    </>
  ),
  // Drawn to the same ink band as the rich-text toolbar's letter labels so
  // they read as one size (#214).
  alignLeft: <path d="M4 6.5h16M4 10.2h10M4 13.8h16M4 17.5h10" />,
  alignCenter: <path d="M4 6.5h16M7 10.2h10M4 13.8h16M7 17.5h10" />,
  alignRight: <path d="M4 6.5h16M10 10.2h10M4 13.8h16M10 17.5h10" />,
  alignJustify: <path d="M4 6.5h16M4 10.2h16M4 13.8h16M4 17.5h16" />,
  // A text block's column (aboard #23): the page, and where its lines sit.
  columnFull: (
    <>
      <rect x="3" y="3.5" width="18" height="17" rx="1.5" />
      <path d="M6.5 8h11M6.5 12h11M6.5 16h11" />
    </>
  ),
  columnLeft: (
    <>
      <rect x="3" y="3.5" width="18" height="17" rx="1.5" />
      <path d="M6.5 8h4M6.5 12h4M6.5 16h4" />
    </>
  ),
  columnRight: (
    <>
      <rect x="3" y="3.5" width="18" height="17" rx="1.5" />
      <path d="M13.5 8h4M13.5 12h4M13.5 16h4" />
    </>
  ),
  listBullet: (
    <>
      <circle cx="5" cy="6.5" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="5" cy="17.5" r="1.2" fill="currentColor" stroke="none" />
      <path d="M9 6.5h11M9 12h11M9 17.5h11" />
    </>
  ),
  link: (
    <>
      <path d="M10.4 13.2a2.8 2.8 0 003.9 0l2.35-2.35a2.8 2.8 0 00-3.9-3.9l-1.1 1.1" />
      <path d="M13.6 10.8a2.8 2.8 0 00-3.9 0l-2.35 2.35a2.8 2.8 0 003.9 3.9l1.1-1.1" />
    </>
  ),
  fullscreen: (
    <path d="M9 4H5a1 1 0 00-1 1v4M15 4h4a1 1 0 011 1v4M9 20H5a1 1 0 01-1-1v-4M15 20h4a1 1 0 001-1v-4" />
  ),
  fullscreenExit: <path d="M4 9h4V5M20 9h-4V5M4 15h4v4M20 15h-4v4" />,
  // A portrait page fitted inside a landscape screen — "fit to screen" (reset
  // zoom), kept visually distinct from the corner-bracket fullscreen icon.
  fitScreen: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <rect x="9.5" y="8" width="5" height="8" rx="0.5" />
    </>
  ),
  toolbarLeft: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M8 3v18M15 12H9m0 0 2.5-2.5M9 12l2.5 2.5" />
    </>
  ),
  toolbarBottom: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M4 17h16M12 10v6m0 0-2.5-2.5M12 16l2.5-2.5" />
    </>
  ),
  // Attach a file: the assistant composer's photos (#353).
  paperclip: (
    <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
  ),
  // A palette: the editor header's layout theme, when it collapses to a mark.
  palette: (
    <>
      <path d="M12 3a9 9 0 100 18c1.4 0 2-1 1.5-2.2-.5-1.2.2-2.3 1.5-2.3h2A3.5 3.5 0 0021 13 9 9 0 0012 3z" />
      <circle cx="7.5" cy="11" r="1" />
      <circle cx="10" cy="7" r="1" />
      <circle cx="14.5" cy="7" r="1" />
    </>
  ),
  // A frame with a column on its right: the editor's side panel (#353).
  panel: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M15 4v16M17.5 8h1M17.5 11h1" />
    </>
  ),
};

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 18,
  strokeWidth = 1.6,
  className,
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}
