"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { common, createLowlight } from "lowlight";
import DOMPurify from "dompurify";
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Code,
  Code2,
  Columns3,
  Eye,
  FileCode2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Rows3,
  Strikethrough,
  Table2,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
  Upload,
  X,
} from "lucide-react";

const tiptapLowlight = createLowlight(common);

const CODE_LANGUAGES = [
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "cpp", label: "C++" },
  { value: "html", label: "HTML / XML" },
  { value: "css", label: "CSS" },
  { value: "sql", label: "SQL" },
  { value: "bash", label: "Bash / Shell" },
  { value: "json", label: "JSON" },
];

function isSafeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) return true;
  return /^(https?:\/\/|mailto:)/i.test(trimmed);
}

function sanitizeEditorHtml(html: string): string {
  if (!html || typeof window === "undefined") return html;
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["script", "style", "object", "embed", "form", "input"],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover", "onfocus"],
    ADD_ATTR: ["target", "rel", "class", "style", "colspan", "rowspan"],
  });
}

function cleanPastedHtml(html: string): string {
  if (!html || typeof window === "undefined") return html;
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    const blockedTags = doc.querySelectorAll("script, style, meta, link, title");
    blockedTags.forEach((node) => node.remove());

    const images = doc.querySelectorAll("img");
    images.forEach((img) => {
      const src = img.getAttribute("src") || "";
      if (src.startsWith("data:") || !isSafeUrl(src)) {
        img.remove();
      }
    });

    const styledElements = doc.querySelectorAll("[style]");
    styledElements.forEach((el) => {
      const htmlEl = el as HTMLElement;
      const preservedAlign = htmlEl.style.textAlign;
      htmlEl.removeAttribute("style");
      if (preservedAlign && ["left", "center", "right", "justify"].includes(preservedAlign)) {
        htmlEl.style.textAlign = preservedAlign;
      }
    });

    const emptySpans = doc.querySelectorAll("span");
    emptySpans.forEach((span) => {
      if (!span.getAttribute("class") && !span.getAttribute("style")) {
        span.replaceWith(...Array.from(span.childNodes));
      }
    });

    return sanitizeEditorHtml(doc.body.innerHTML);
  } catch {
    return sanitizeEditorHtml(html);
  }
}

export interface HtmlEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  minHeight?: string;
}

export function HtmlEditor({
  value,
  onChange,
  placeholder = "Tulis konten materi di sini...",
  className = "",
  minHeight = "300px",
}: HtmlEditorProps) {
  const [isSourceMode, setIsSourceMode] = useState(false);
  const [sourceCode, setSourceCode] = useState(value || "");
  const [toolbarTick, setToolbarTick] = useState(0);
  const [isMounted, setIsMounted] = useState(false);

  // modal tautan
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkText, setLinkText] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  // modal gambar
  const [showImageModal, setShowImageModal] = useState(false);
  const [imageTab, setImageTab] = useState<"upload" | "url">("upload");
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // lacak nilai html terakhir agar tidak reset kursor
  const lastEmittedHtmlRef = useRef<string>(value || "");

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        codeBlock: false,
        link: false,
        underline: false,
        heading: { levels: [2, 3, 4] },
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        HTMLAttributes: {
          rel: "noopener noreferrer",
          target: "_blank",
        },
        validate: (href) => isSafeUrl(href),
      }),
      Image.configure({
        inline: false,
        allowBase64: false,
        HTMLAttributes: {
          class: "rounded-xl max-w-full h-auto my-3 border border-border/60",
        },
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Placeholder.configure({
        placeholder,
      }),
      Table.configure({
        resizable: false,
        HTMLAttributes: {
          class: "tiptap-table",
        },
      }),
      TableRow,
      TableHeader,
      TableCell,
      CodeBlockLowlight.configure({
        lowlight: tiptapLowlight,
        defaultLanguage: "javascript",
      }),
    ],
    [placeholder]
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: value ? sanitizeEditorHtml(value) : "",
    editorProps: {
      attributes: {
        class: "outline-none w-full min-h-full px-5 py-4",
      },
      transformPastedHTML: (html) => cleanPastedHtml(html),
    },
    onUpdate: ({ editor: activeEditor }) => {
      const hasStructuralNodes = Boolean(
        activeEditor.getHTML().match(/<(img|hr|table|pre|iframe)\b/i)
      );
      const nextHtml =
        activeEditor.isEmpty && !hasStructuralNodes
          ? ""
          : sanitizeEditorHtml(activeEditor.getHTML());
      lastEmittedHtmlRef.current = nextHtml;
      setSourceCode(nextHtml);
      onChange(nextHtml);
      setToolbarTick((prev) => prev + 1);
    },
    onSelectionUpdate: () => {
      setToolbarTick((prev) => prev + 1);
    },
  });

  // sinkronisasi perubahan prop value dari luar
  useEffect(() => {
    const incoming = value || "";
    if (!editor) return;
    if (isSourceMode) {
      setSourceCode(incoming);
      return;
    }
    if (incoming !== lastEmittedHtmlRef.current) {
      const cleaned = incoming ? sanitizeEditorHtml(incoming) : "";
      lastEmittedHtmlRef.current = incoming;
      setSourceCode(cleaned);
      editor.commands.setContent(cleaned, { emitUpdate: false });
    }
  }, [value, editor, isSourceMode]);

  const handleToggleMode = useCallback(() => {
    if (!editor) return;
    if (!isSourceMode) {
      const html =
        editor.isEmpty && !editor.getHTML().match(/<(img|hr|table|pre|iframe)\b/i)
          ? ""
          : sanitizeEditorHtml(editor.getHTML());
      setSourceCode(html);
      setIsSourceMode(true);
      return;
    }

    const cleaned = sourceCode.trim() ? sanitizeEditorHtml(sourceCode) : "";
    lastEmittedHtmlRef.current = cleaned;
    editor.commands.setContent(cleaned, { emitUpdate: false });
    onChange(cleaned);
    setIsSourceMode(false);
  }, [editor, isSourceMode, sourceCode, onChange]);

  const handleSourceChange = (nextRaw: string) => {
    setSourceCode(nextRaw);
    lastEmittedHtmlRef.current = nextRaw;
    onChange(nextRaw);
  };

  // deteksi heading atau paragraf aktif
  const activeBlockValue = useMemo(() => {
    if (!editor) return "p";
    if (editor.isActive("heading", { level: 2 })) return "h2";
    if (editor.isActive("heading", { level: 3 })) return "h3";
    if (editor.isActive("heading", { level: 4 })) return "h4";
    return "p";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, toolbarTick]);

  const handleBlockChange = (block: string) => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (block === "p") chain.setParagraph().run();
    else if (block === "h2") chain.toggleHeading({ level: 2 }).run();
    else if (block === "h3") chain.toggleHeading({ level: 3 }).run();
    else if (block === "h4") chain.toggleHeading({ level: 4 }).run();
  };

  // handler tautan
  const openLinkDialog = () => {
    if (!editor) return;
    const prevHref = (editor.getAttributes("link").href as string) || "";
    const { from, to } = editor.state.selection;
    const selectedText = from !== to ? editor.state.doc.textBetween(from, to, " ") : "";
    setLinkUrl(prevHref);
    setLinkText(selectedText);
    setLinkError(null);
    setShowLinkModal(true);
  };

  const applyLink = () => {
    if (!editor) return;
    const trimmedUrl = linkUrl.trim();
    if (!trimmedUrl) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setShowLinkModal(false);
      return;
    }
    const normalized =
      /^(https?:\/\/|mailto:|\/|#)/i.test(trimmedUrl)
        ? trimmedUrl
        : `https://${trimmedUrl}`;

    if (!isSafeUrl(normalized)) {
      setLinkError("URL tautan tidak valid. Gunakan protokol https://, http://, atau jalur relatif.");
      return;
    }

    const { from, to } = editor.state.selection;
    if (from === to) {
      const label = linkText.trim() || normalized;
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: label,
          marks: [{ type: "link", attrs: { href: normalized } }],
        })
        .run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href: normalized }).run();
    }
    setShowLinkModal(false);
  };

  // handler gambar
  const openImageDialog = () => {
    setImageTab("upload");
    setImageUrl("");
    setImageAlt("");
    setUploadError(null);
    setShowImageModal(true);
  };

  const insertImageUrl = () => {
    if (!editor) return;
    const trimmed = imageUrl.trim();
    if (!trimmed || !isSafeUrl(trimmed)) {
      setUploadError("URL gambar harus diawali https://, http://, atau /");
      return;
    }
    editor
      .chain()
      .focus()
      .setImage({ src: trimmed, alt: imageAlt.trim() || "Ilustrasi materi" })
      .run();
    setShowImageModal(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editor) return;

    if (file.size > 5 * 1024 * 1024) {
      setUploadError("Ukuran file melebihi batas maksimal 5 MB.");
      return;
    }

    setUploadingImage(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("bucket", "course-assets");

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setUploadError(data.error || "Gagal mengunggah gambar ke server.");
        return;
      }

      editor
        .chain()
        .focus()
        .setImage({
          src: data.url,
          alt: imageAlt.trim() || file.name.replace(/\.[^/.]+$/, ""),
        })
        .run();
      setShowImageModal(false);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Kesalahan jaringan saat mengunggah.";
      setUploadError(message);
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // statistik kata dan karakter
  const stats = useMemo(() => {
    const text = editor ? editor.getText().trim() : "";
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    return { words, chars: text.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, toolbarTick]);

  const btnClass = (active = false, disabled = false) =>
    `p-1.5 rounded-lg transition-colors flex items-center justify-center shrink-0 border ${
      disabled
        ? "opacity-40 cursor-not-allowed border-transparent text-muted-foreground"
        : active
        ? "bg-primary/15 text-primary border-primary/25 shadow-xs"
        : "border-transparent text-foreground/75 hover:bg-muted/80 hover:text-foreground"
    }`;

  const inCodeBlock = Boolean(editor?.isActive("codeBlock"));
  const inTable = Boolean(editor?.isActive("table"));
  const currentCodeLang = (editor?.getAttributes("codeBlock").language as string) || "javascript";

  return (
    <div
      className={`w-full border border-border rounded-2xl overflow-hidden bg-card flex flex-col shadow-xs ${className}`}
    >
      {/* bilah alat pemformatan utama */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-muted/40 border-b border-border">
        <div className="flex flex-wrap items-center gap-1">
          {/* riwayat undo dan redo */}
          <div className="flex items-center gap-0.5 pr-1.5 border-r border-border">
            <button
              type="button"
              disabled={isSourceMode || !editor?.can().undo()}
              onClick={() => editor?.chain().focus().undo().run()}
              className={btnClass(false, isSourceMode || !editor?.can().undo())}
              title="Batalkan (Ctrl+Z)"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isSourceMode || !editor?.can().redo()}
              onClick={() => editor?.chain().focus().redo().run()}
              className={btnClass(false, isSourceMode || !editor?.can().redo())}
              title="Ulangi (Ctrl+Y)"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          {/* pemilih gaya blok heading */}
          <div className="flex items-center pr-1.5 border-r border-border">
            <select
              disabled={isSourceMode || !editor}
              value={activeBlockValue}
              onChange={(e) => handleBlockChange(e.target.value)}
              className="text-xs font-semibold bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground focus:outline-none focus:border-primary disabled:opacity-40 cursor-pointer"
              title="Gaya Paragraf atau Heading"
            >
              <option value="p">Paragraf Normal</option>
              <option value="h2">Heading 2 (Sub-Bab)</option>
              <option value="h3">Heading 3 (Bagian)</option>
              <option value="h4">Heading 4 (Poin)</option>
            </select>
          </div>

          {/* pemformatan gaya teks */}
          <div className="flex items-center gap-0.5 pr-1.5 border-r border-border">
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().toggleBold().run()}
              className={btnClass(Boolean(editor?.isActive("bold")), isSourceMode)}
              title="Tebal (Ctrl+B)"
            >
              <Bold className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              className={btnClass(Boolean(editor?.isActive("italic")), isSourceMode)}
              title="Miring (Ctrl+I)"
            >
              <Italic className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().toggleUnderline().run()}
              className={btnClass(Boolean(editor?.isActive("underline")), isSourceMode)}
              title="Garis Bawah (Ctrl+U)"
            >
              <UnderlineIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().toggleStrike().run()}
              className={btnClass(Boolean(editor?.isActive("strike")), isSourceMode)}
              title="Coret"
            >
              <Strikethrough className="w-4 h-4" />
            </button>
          </div>

          {/* perataan teks */}
          <div className="flex items-center gap-0.5 pr-1.5 border-r border-border">
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().setTextAlign("left").run()}
              className={btnClass(Boolean(editor?.isActive({ textAlign: "left" })), isSourceMode)}
              title="Rata Kiri"
            >
              <AlignLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().setTextAlign("center").run()}
              className={btnClass(Boolean(editor?.isActive({ textAlign: "center" })), isSourceMode)}
              title="Rata Tengah"
            >
              <AlignCenter className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().setTextAlign("right").run()}
              className={btnClass(Boolean(editor?.isActive({ textAlign: "right" })), isSourceMode)}
              title="Rata Kanan"
            >
              <AlignRight className="w-4 h-4" />
            </button>
          </div>

          {/* daftar poin kutipan dan garis pembatas */}
          <div className="flex items-center gap-0.5 pr-1.5 border-r border-border">
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
              className={btnClass(Boolean(editor?.isActive("bulletList")), isSourceMode)}
              title="Daftar Poin"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              className={btnClass(Boolean(editor?.isActive("orderedList")), isSourceMode)}
              title="Daftar Bernomor"
            >
              <ListOrdered className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
              className={btnClass(Boolean(editor?.isActive("blockquote")), isSourceMode)}
              title="Kutipan / Catatan Penting"
            >
              <Quote className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().setHorizontalRule().run()}
              className={btnClass(false, isSourceMode)}
              title="Garis Pemisah Horizontal"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>

          {/* blok kode tautan gambar dan tabel */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().toggleCode().run()}
              className={btnClass(Boolean(editor?.isActive("code")), isSourceMode)}
              title="Kode Sebaris"
            >
              <Code className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
              className={btnClass(inCodeBlock, isSourceMode)}
              title="Blok Kode Berwarna"
            >
              <FileCode2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={openLinkDialog}
              className={btnClass(Boolean(editor?.isActive("link")), isSourceMode)}
              title="Sisipkan Tautan"
            >
              <Link2 className="w-4 h-4" />
            </button>
            {editor?.isActive("link") && !isSourceMode && (
              <button
                type="button"
                onClick={() => editor.chain().focus().unsetLink().run()}
                className={btnClass(false, false)}
                title="Hapus Tautan"
              >
                <Unlink className="w-4 h-4 text-rose-500" />
              </button>
            )}
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={openImageDialog}
              className={btnClass(false, isSourceMode)}
              title="Sisipkan atau Unggah Gambar"
            >
              <ImagePlus className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isSourceMode || !editor}
              onClick={() =>
                editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
              }
              className={btnClass(inTable, isSourceMode)}
              title="Sisipkan Tabel 3x3"
            >
              <Table2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* tombol alih mode visual ke html mentah */}
        <button
          type="button"
          onClick={handleToggleMode}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors shrink-0 ${
            isSourceMode
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-background text-foreground border-border hover:bg-muted"
          }`}
        >
          {isSourceMode ? (
            <>
              <Eye className="w-3.5 h-3.5" />
              Mode Visual
            </>
          ) : (
            <>
              <Code2 className="w-3.5 h-3.5" />
              Kode HTML
            </>
          )}
        </button>
      </div>

      {/* bilah kontekstual blok kode atau tabel */}
      {!isSourceMode && (inCodeBlock || inTable) && editor && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 bg-muted/25 border-b border-border text-xs">
          {inCodeBlock && (
            <div className="flex items-center gap-2">
              <span className="font-medium text-muted-foreground">Bahasa Blok Kode</span>
              <select
                value={currentCodeLang}
                onChange={(e) =>
                  editor.chain().focus().updateAttributes("codeBlock", { language: e.target.value }).run()
                }
                className="bg-background border border-border rounded-lg px-2 py-1 text-xs font-medium text-foreground focus:outline-none focus:border-primary"
              >
                {CODE_LANGUAGES.map((lang) => (
                  <option key={lang.value} value={lang.value}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {inTable && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-muted-foreground mr-1">Kontrol Tabel</span>
              <button
                type="button"
                onClick={() => editor.chain().focus().addRowAfter().run()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-background border border-border hover:bg-muted text-foreground font-medium"
              >
                <Rows3 className="w-3.5 h-3.5" /> + Baris
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().addColumnAfter().run()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-background border border-border hover:bg-muted text-foreground font-medium"
              >
                <Columns3 className="w-3.5 h-3.5" /> + Kolom
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteRow().run()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-background border border-border hover:bg-rose-500/10 hover:text-rose-600 text-foreground font-medium"
              >
                Hapus Baris
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteColumn().run()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-background border border-border hover:bg-rose-500/10 hover:text-rose-600 text-foreground font-medium"
              >
                Hapus Kolom
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteTable().run()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/10 text-rose-600 border border-rose-500/20 hover:bg-rose-500/20 font-medium"
              >
                <Trash2 className="w-3.5 h-3.5" /> Hapus Tabel
              </button>
            </div>
          )}
        </div>
      )}

      {/* area penyuntingan utama */}
      <div className="relative w-full flex-1 bg-background" style={{ minHeight }}>
        {isSourceMode ? (
          <textarea
            value={sourceCode}
            onChange={(e) => handleSourceChange(e.target.value)}
            placeholder="<h2>Judul Bagian</h2>\n<p>Tulis atau tempel struktur HTML materi di sini...</p>"
            spellCheck={false}
            className="w-full h-full min-h-[inherit] p-4 bg-[#0d1117] text-emerald-300 font-mono text-xs leading-relaxed outline-none resize-y"
            style={{ minHeight }}
          />
        ) : (
          <div
            onClick={() => editor?.commands.focus()}
            className="tiptap-editor learning-content w-full h-full cursor-text text-foreground"
            style={{ minHeight }}
          >
            <EditorContent editor={editor} className="w-full h-full" />
          </div>
        )}
      </div>

      {/* catatan kaki statistik dokumen */}
      <div className="flex items-center justify-between px-4 py-2 bg-muted/30 border-t border-border text-[11px] font-medium text-muted-foreground">
        <span>
          {isSourceMode
            ? "Mode HTML Mentah (otomatis disanitasi saat kembali ke mode visual)"
            : "Ketik '/' atau gunakan bilah alat di atas. Tempel teks otomatis membersihkan gaya eksternal."}
        </span>
        <span className="shrink-0 ml-3">
          {stats.words} kata · {stats.chars} karakter
        </span>
      </div>

      {/* portal modal sisipkan tautan */}
      {isMounted &&
        showLinkModal &&
        createPortal(
          <div className="fixed inset-0 z-120 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
            <div className="w-full max-w-md bg-card border border-border rounded-2xl shadow-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-foreground">Sisipkan Tautan</h3>
                <button
                  type="button"
                  onClick={() => setShowLinkModal(false)}
                  className="p-1.5 rounded-xl text-muted-foreground hover:bg-muted"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {linkError && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{linkError}</span>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1.5">
                    Alamat URL Tujuan
                  </label>
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://contoh.com/referensi"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        applyLink();
                      }
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-xl focus:outline-none focus:border-primary"
                  />
                </div>

                {editor && editor.state.selection.from === editor.state.selection.to && (
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      Teks Tampilan Tautan
                    </label>
                    <input
                      type="text"
                      value={linkText}
                      onChange={(e) => setLinkText(e.target.value)}
                      placeholder="Baca dokumentasi resmi"
                      className="w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-xl focus:outline-none focus:border-primary"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLinkModal(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-border hover:bg-muted text-foreground"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={applyLink}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  <Check className="w-3.5 h-3.5" />
                  Simpan Tautan
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* portal modal sisipkan atau unggah gambar */}
      {isMounted &&
        showImageModal &&
        createPortal(
          <div className="fixed inset-0 z-120 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
            <div className="w-full max-w-md bg-card border border-border rounded-2xl shadow-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-foreground">Sisipkan Gambar</h3>
                <button
                  type="button"
                  onClick={() => setShowImageModal(false)}
                  className="p-1.5 rounded-xl text-muted-foreground hover:bg-muted"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-muted/60 border border-border">
                <button
                  type="button"
                  onClick={() => {
                    setImageTab("upload");
                    setUploadError(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                    imageTab === "upload"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Unggah File
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImageTab("url");
                    setUploadError(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                    imageTab === "url"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Tautan URL
                </button>
              </div>

              {uploadError && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1.5">
                  Teks Alternatif / Keterangan Gambar
                </label>
                <input
                  type="text"
                  value={imageAlt}
                  onChange={(e) => setImageAlt(e.target.value)}
                  placeholder="Contoh diagram arsitektur sistem"
                  className="w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-xl focus:outline-none focus:border-primary"
                />
              </div>

              {imageTab === "upload" ? (
                <div className="space-y-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-8 px-4 border-2 border-dashed border-border hover:border-primary/60 rounded-2xl flex flex-col items-center justify-center gap-2 text-center bg-muted/20 hover:bg-muted/40 transition-colors"
                  >
                    <Upload className="w-6 h-6 text-primary" />
                    <span className="text-sm font-semibold text-foreground">
                      {uploadingImage ? "Sedang mengunggah gambar..." : "Pilih Gambar dari Perangkat"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      JPG, PNG, WEBP, GIF, atau SVG (maksimal 5 MB)
                    </span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      URL Gambar
                    </label>
                    <input
                      type="url"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://contoh.com/aset/ilustrasi.png"
                      className="w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-xl focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowImageModal(false)}
                      className="px-4 py-2 text-xs font-semibold rounded-xl border border-border hover:bg-muted text-foreground"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={insertImageUrl}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Sisipkan Gambar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
