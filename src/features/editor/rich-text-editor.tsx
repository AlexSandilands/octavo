"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Icon } from "@/components/icons";
import {
  TEXT_SIZES,
  textAlignClass,
  textSizePx,
  type BlockPatch,
  type TextAlign,
  type TextSize,
} from "@/lib/blocks";
import { externalHref } from "@/lib/rich-text";
import { stringToDoc, type RichTextValue } from "@/lib/rich-text-doc";
import { Underline, Link } from "./rich-text-marks";
import { Paint, setPaint } from "./text-paint-mark";
import { TextPaintControls } from "./text-paint-controls";
import { CAP_NUDGE } from "./cap-nudge";
import { BarRule } from "./bar-rule";
import { TextColumnControl } from "./text-column-control";
import type { Column } from "@/lib/page-bands";
import { useBarFit } from "./use-bar-fit";
import { StyledBulletList } from "./bullet-list-node";
import { BulletControls } from "./bullet-controls";
import { useBulletChoices } from "./bullet-choices";
import { defaultListAttrs } from "@/lib/bullet-library";

// The editing surface for a body-text block. A Tiptap editor styled to match the
// reader's themed paragraph exactly, with a floating toolbar (size, alignment, bold,
// italic, underline, font, colour, lists, link) shown while the block is selected. Output is
// the structured rich-text JSON the reader renders through React (content v3 —
// see src/lib/rich-text-doc.ts). Editor-only (client), so Tiptap never reaches
// the reader bundle; the read-only path renders the same JSON in BlockView.
export function RichTextEditor({
  value,
  size,
  align = "left",
  column,
  selected,
  onChange,
  afterToolbar,
}: {
  value: RichTextValue;
  size: TextSize;
  align?: TextAlign;
  /** The block's column in a two-column band; absent spans the page. */
  column?: Column;
  selected: boolean;
  onChange: (patch: BlockPatch) => void;
  /** The toolbar's last control (the assistant's Ask). */
  afterToolbar?: ReactNode;
}) {
  // Fixed for the page's life (the server hands them over), so the editor,
  // built once, can keep the ones it starts with.
  const { library, defaultKey, images } = useBulletChoices();
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        bulletList: false,
      }),
      StyledBulletList.configure({
        newAttrs: () => defaultListAttrs(defaultKey, library),
        resolve: (imageId) =>
          images[imageId] ?? library.find((b) => b.imageId === imageId)?.image,
      }),
      Underline,
      Link,
      Paint,
    ],
    // Seed once from the stored value: a v3 doc is Tiptap's own JSON shape; a
    // legacy string is converted to that shape first. The editor is uncontrolled
    // afterwards, so autosave re-renders never reset the caret.
    content: typeof value === "string" ? stringToDoc(value) : value,
    editorProps: {
      attributes: {
        class: "rich-text outline-none",
        // The overflow measurement finds the body through this and reads its
        // children as the document's top-level nodes (see page-metrics.ts).
        "data-text-body": "",
      },
    },
    // Store the structured JSON (content v3). Tiptap's JSONContent is the loose
    // shape of our RichDoc; the schema re-validates (and tightens) it on save.
    // The JSON round-trip is load-bearing: ProseMirror builds `attrs` objects
    // with a null prototype, and React Flight silently replaces non-plain
    // objects with opaque temporary references when the autosave posts to the
    // server action — the server would receive `attrs: [Function]` and reject
    // the save (broke link marks and ordered lists, whose attrs are non-empty).
    onUpdate: ({ editor }) =>
      onChange({
        text: JSON.parse(JSON.stringify(editor.getJSON())) as RichTextValue,
      }),
  });

  // When the block is deselected (a click anywhere outside it), drop its
  // lingering text highlight so deselection behaves like a normal document. The
  // canvas pan/zoom layer captures the pointer on an outside press, which
  // suppresses the browser's native click-to-collapse. Collapsing ProseMirror's
  // own selection first leaves it no range to re-paint; then blur and clear the
  // DOM selection. No focus is taken (the chain never calls `.focus()`), so a
  // click that lands on another control keeps it.
  useEffect(() => {
    if (selected || !editor) return;
    editor.chain().setTextSelection(editor.state.selection.head).blur().run();
    const domSel = window.getSelection();
    if (domSel && editor.view.dom.contains(domSel.anchorNode)) {
      domSel.removeAllRanges();
    }
  }, [selected, editor]);

  return (
    <div className="relative">
      {selected && editor && (
        <Toolbar
          editor={editor}
          size={size}
          align={align}
          column={column}
          onChange={onChange}
          trailing={afterToolbar}
        />
      )}
      <div
        // While selected, show the normal text caret instead of the block's
        // pointer cursor; unselected blocks keep the pointer (click to select).
        className={`text-body font-serif ${textAlignClass(align)} ${selected ? "cursor-text" : ""}`}
        style={{ fontSize: textSizePx(size), lineHeight: 1.62 }}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

function Toolbar({
  editor,
  size,
  align,
  column,
  onChange,
  trailing,
}: {
  editor: Editor;
  size: TextSize;
  align: TextAlign;
  column?: Column;
  onChange: (patch: BlockPatch) => void;
  trailing?: ReactNode;
}) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkValue, setLinkValue] = useState("");
  // The words the font menu acts on, held while it has focus.
  const range = useRef<{ from: number; to: number } | null>(null);
  const paint = editor.getAttributes("paint");
  // Kept inside the canvas: Ask, its last control, must stay in reach.
  const bar = useBarFit<HTMLDivElement>();

  const openLink = () => {
    setLinkValue((editor.getAttributes("link").href as string) ?? "");
    setLinkOpen(true);
  };
  const applyLink = () => {
    const raw = linkValue.trim();
    // Upgrade scheme-less URLs (example.com → https://example.com) and reject
    // anything that can't be a safe link, so the stored href always survives
    // the reader's sanitiser.
    const href = externalHref(raw);
    if (!href) {
      editor.chain().focus().extendMarkRange("link").unsetMark("link").run();
    } else if (editor.state.selection.empty) {
      // No selection: insert the URL (as typed) as its own linked text.
      editor
        .chain()
        .focus()
        .insertContent(`<a href="${href.replace(/"/g, "&quot;")}">${raw}</a> `)
        .run();
    } else {
      editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .setMark("link", { href })
        .run();
    }
    setLinkOpen(false);
  };

  return (
    <div
      data-block-bar
      ref={bar}
      className="border-hair chrome-unscaled absolute bottom-full left-0 z-20 mb-2 flex w-max flex-col gap-1.5 rounded-[8px] border bg-white p-1.5 shadow-[0_4px_14px_rgba(40,36,28,0.16)]"
    >
      <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
        <div className="border-hair flex overflow-hidden rounded-[6px] border">
          {TEXT_SIZES.map((s) => (
            <TbBtn
              key={s.value}
              label={s.label}
              title={`Text size ${s.label}`}
              active={size === s.value}
              onClick={() => onChange({ size: s.value })}
            />
          ))}
        </div>
        <div
          role="group"
          aria-label="Text alignment"
          className="border-hair flex overflow-hidden rounded-[6px] border"
        >
          {TEXT_ALIGNS.map((a) => (
            <TbBtn
              key={a.value}
              icon={a.icon}
              title={a.title}
              active={align === a.value}
              onClick={() => onChange({ align: a.value })}
            />
          ))}
        </div>
        <TextColumnControl column={column} onChange={onChange} />
        <BarRule />
        <TbBtn
          label="B"
          labelClass="font-bold"
          title="Bold"
          active={editor.isActive("bold")}
          onClick={() => editor.chain().focus().toggleBold().run()}
        />
        <TbBtn
          label="I"
          labelClass="font-serif italic"
          labelFont="serif"
          title="Italic"
          active={editor.isActive("italic")}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        />
        <TbBtn
          label="U"
          labelClass="underline"
          title="Underline"
          active={editor.isActive("underline")}
          onClick={() => editor.chain().focus().toggleMark("underline").run()}
        />
        <BarRule />
        <TextPaintControls
          label="Selected text"
          color={paint.color ?? undefined}
          font={paint.font ?? undefined}
          onBeforeOpen={() => {
            const { from, to } = editor.state.selection;
            range.current = { from, to };
          }}
          onColor={(color) => setPaint(editor, { color })}
          onFont={(font) => setPaint(editor, { font }, range.current)}
        />
        <BarRule />
        <TbBtn
          icon="listBullet"
          title="Bullet list"
          active={editor.isActive("bulletList")}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        />
        <BulletControls editor={editor} />
        <TbBtn
          label="1."
          title="Numbered list"
          active={editor.isActive("orderedList")}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        />
        <BarRule />
        <TbBtn
          icon="link"
          title="Link"
          active={editor.isActive("link") || linkOpen}
          onClick={openLink}
        />
        {trailing}
      </div>

      {linkOpen && (
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            type="url"
            value={linkValue}
            placeholder="https://…"
            onChange={(e) => setLinkValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              } else if (e.key === "Escape") {
                setLinkOpen(false);
              }
            }}
            className="border-hair text-body h-7 w-52 rounded-[6px] border px-2 font-sans text-[12px] outline-none focus:border-accent"
          />
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={applyLink}
            className="bg-accent text-paper h-7 rounded-[6px] px-2.5 font-sans text-[11px] font-semibold"
          >
            Apply
          </button>
        </div>
      )}
    </div>
  );
}

export { CAP_NUDGE };

const TEXT_ALIGNS = [
  { value: "left", icon: "alignLeft", title: "Align left" },
  { value: "center", icon: "alignCenter", title: "Align centre" },
  { value: "right", icon: "alignRight", title: "Align right" },
  { value: "justify", icon: "alignJustify", title: "Justify text" },
] as const satisfies readonly {
  value: TextAlign;
  icon: string;
  title: string;
}[];

export function TbBtn({
  label,
  labelClass = "",
  labelFont = "sans",
  icon,
  title,
  active,
  onClick,
}: {
  label?: string;
  labelClass?: string;
  /** Which family the label is set in — picks its cap-height nudge. */
  labelFont?: keyof typeof CAP_NUDGE;
  icon?:
    | "listBullet"
    | "link"
    | "columnFull"
    | "columnLeft"
    | "columnRight"
    | (typeof TEXT_ALIGNS)[number]["icon"];
  title: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      // Keep the editor's selection while clicking a formatting control.
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`rich-text-tool flex h-7 min-w-7 cursor-pointer items-center justify-center px-1.5 font-sans text-[12px] font-semibold transition-colors ${
        active
          ? "bg-accent text-paper"
          : "text-muted hover:bg-accent-wash hover:text-accent bg-white"
      }`}
    >
      {icon ? (
        <Icon name={icon} size={15} />
      ) : (
        <span className={`${CAP_NUDGE[labelFont]} ${labelClass}`}>{label}</span>
      )}
    </button>
  );
}
