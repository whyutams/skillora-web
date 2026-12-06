"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import CodeMirror, { ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { vscodeDark } from "@uiw/codemirror-theme-vscode";
import { cpp } from "@codemirror/lang-cpp";
import { python } from "@codemirror/lang-python";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { javascript } from "@codemirror/lang-javascript";
import { java } from "@codemirror/lang-java";
import { linter, lintGutter, Diagnostic } from "@codemirror/lint";
import { EditorView, keymap } from "@codemirror/view";
import { Prec, Extension } from "@codemirror/state";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileCode2,
  Globe,
  Keyboard,
  Lightbulb,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Target,
  Terminal as TerminalIcon,
  X,
  XCircle,
} from "lucide-react";
import { highlightCode } from "@/utils/codeHighlighter";
import { getStarterCodePlaceholder, calculateCodeMatch } from "@/utils/codeStarterTemplate";
import { analyzeCodeSyntax, parseCompilerErrors, CodeDiagnostic } from "@/utils/codeDiagnostic";
import {
  InteractiveInputStep,
  parseInteractiveSteps,
  extractFinalProgramOutput,
} from "@/utils/interactiveRunner";
import { isPyodideReady, runPythonWithPyodide } from "@/utils/pyodideRunner";
import {
  WEB_FILE_TABS,
  WebCodeBundle,
  WebFileTab,
  buildWebBundleSrcDoc,
  parseWebBundle,
  serializeWebBundle,
} from "@/utils/webBundle";
import {
  CustomSlotType,
  extractCustomSlots,
  hasCustomSlots,
  highlightCodeWithSlotChips,
  resolveSlotExamplesForExecution,
} from "@/utils/customCodeSlots";

export interface WebCodeEditorProps {
  initialCode?: string;
  targetCode?: string;
  dynamicValues?: string[];
  language?: "cpp" | "python" | "javascript" | "web" | "java" | string;
  fileName?: string;
  title?: string;
  tips?: string;
  disableDraftStorage?: boolean;
  enableSlotHelper?: boolean;
  onChange?: (code: string) => void;
  onPracticeMatchChange?: (state: {
    isMatched: boolean;
    matchPercentage: number;
    code: string;
    hasRunSuccess: boolean;
    slotIssues?: string[];
  }) => void;
}

interface TerminalEntry {
  type: "cmd" | "prompt" | "input" | "output" | "error" | "info";
  text: string;
}

type CanonicalLang = "cpp" | "python" | "javascript" | "web" | "java";

function normalizeLanguage(raw?: string): CanonicalLang {
  const lower = (raw || "cpp").toLowerCase().trim();
  if (lower === "html" || lower === "htm" || lower === "web" || lower === "css") return "web";
  if (lower === "python" || lower === "py") return "python";
  if (lower === "javascript" || lower === "js" || lower === "node") return "javascript";
  if (lower === "java") return "java";
  return "cpp";
}

function getDefaultFileName(lang: CanonicalLang): string {
  switch (lang) {
    case "python":
      return "main.py";
    case "javascript":
      return "index.js";
    case "web":
      return "index.html · style.css · script.js";
    case "java":
      return "Main.java";
    case "cpp":
    default:
      return "main.cpp";
  }
}

function getRunCommandLabel(lang: CanonicalLang, file: string): string {
  switch (lang) {
    case "python":
      return `$ python3 ${file}`;
    case "javascript":
      return `$ node ${file}`;
    case "web":
      return "$ pratinjau index.html + style.css + script.js";
    case "java":
      return `$ javac ${file} && java Main`;
    case "cpp":
    default:
      return `$ g++ ${file} -o main && ./main`;
  }
}

export default function WebCodeEditor({
  initialCode,
  targetCode,
  dynamicValues = [],
  language = "cpp",
  fileName,
  title = "Editor Kode Praktik",
  tips,
  disableDraftStorage = false,
  enableSlotHelper = false,
  onChange,
  onPracticeMatchChange,
}: WebCodeEditorProps) {
  const canonicalLang = useMemo(() => normalizeLanguage(language), [language]);
  const resolvedFileName = fileName || getDefaultFileName(canonicalLang);

  const resolvedStarterCode = useMemo(() => {
    if (targetCode && initialCode !== undefined) {
      return initialCode;
    }
    if (disableDraftStorage && initialCode !== undefined) {
      return initialCode;
    }
    return getStarterCodePlaceholder(canonicalLang, initialCode);
  }, [canonicalLang, initialCode, targetCode, disableDraftStorage]);

  const [code, setCode] = useState<string>(resolvedStarterCode);
  const [draftRestored, setDraftRestored] = useState(false);

  // tab aktif khusus mode web 3 file
  const [activeWebTab, setActiveWebTab] = useState<WebFileTab>("html");
  const [targetWebTab, setTargetWebTab] = useState<WebFileTab>("html");

  // status eksekusi dan terminal
  const [isRunning, setIsRunning] = useState(false);
  const [executionStatusText, setExecutionStatusText] = useState<string | null>(null);
  const [terminalEntries, setTerminalEntries] = useState<TerminalEntry[]>([]);
  const [activeBottomTab, setActiveBottomTab] = useState<"output" | "preview">(
    canonicalLang === "web" ? "preview" : "output"
  );
  const [webPreviewDoc, setWebPreviewDoc] = useState<string>("");
  const [previewRenderKey, setPreviewRenderKey] = useState(0);
  const [hasRunSuccess, setHasRunSuccess] = useState(false);

  // input interaktif di terminal
  const [interactiveSteps, setInteractiveSteps] = useState<InteractiveInputStep[]>([]);
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [collectedInputs, setCollectedInputs] = useState<string[]>([]);
  const [currentInputValue, setCurrentInputValue] = useState("");
  const [isWaitingInput, setIsWaitingInput] = useState(false);

  // diagnostik dan modal pendukung
  const [compilerDiagnostics, setCompilerDiagnostics] = useState<CodeDiagnostic[]>([]);
  const [showTargetCode, setShowTargetCode] = useState(false);
  const [showDiagnosticsList, setShowDiagnosticsList] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  const cmRef = useRef<ReactCodeMirrorRef | null>(null);
  const terminalScrollRef = useRef<HTMLDivElement>(null);
  const terminalInputRef = useRef<HTMLInputElement>(null);
  const draftKeyRef = useRef<string>("");

  useEffect(() => {
    setIsMounted(true);
    setActiveBottomTab(canonicalLang === "web" ? "preview" : "output");
  }, [canonicalLang]);

  // urai bundel 3 file html css js dari string kode utama
  const webBundle = useMemo<WebCodeBundle>(() => {
    if (canonicalLang !== "web") {
      return { html: "", css: "", js: "" };
    }
    return parseWebBundle(code);
  }, [canonicalLang, code]);

  const targetWebBundle = useMemo<WebCodeBundle>(() => {
    if (canonicalLang !== "web" || !targetCode) {
      return { html: "", css: "", js: "" };
    }
    return parseWebBundle(targetCode);
  }, [canonicalLang, targetCode]);

  const activeEditorValue = canonicalLang === "web" ? webBundle[activeWebTab] : code;

  // pulihkan draf lokal bila peserta belum memiliki kode tersimpan di server
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (disableDraftStorage) {
      setCode(resolvedStarterCode);
      setDraftRestored(false);
      return;
    }

    const key = `skillora_code_draft_${window.location.pathname}_${canonicalLang}_${title}`;
    draftKeyRef.current = key;

    if (!resolvedStarterCode) {
      try {
        const savedDraft = window.localStorage.getItem(key);
        if (savedDraft && savedDraft.trim().length > 0) {
          setCode(savedDraft);
          setDraftRestored(true);
          return;
        }
      } catch {
        // abaikan gangguan akses penyimpanan lokal
      }
    }

    setCode(resolvedStarterCode);
    setDraftRestored(false);
  }, [resolvedStarterCode, canonicalLang, title, disableDraftStorage]);

  // simpan draf otomatis saat mengetik dengan jeda debounce
  useEffect(() => {
    if (disableDraftStorage || typeof window === "undefined" || !draftKeyRef.current) return;
    const timer = window.setTimeout(() => {
      try {
        if (code.trim().length > 0) {
          window.localStorage.setItem(draftKeyRef.current, code);
        } else {
          window.localStorage.removeItem(draftKeyRef.current);
        }
      } catch {
        // abaikan batas kuota penyimpanan lokal
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [code, disableDraftStorage]);

  // perbarui pratinjau web otomatis ketika ketiga file diubah
  useEffect(() => {
    if (canonicalLang !== "web") return;
    const bundleToPreview = enableSlotHelper
      ? parseWebBundle(resolveSlotExamplesForExecution(code))
      : webBundle;
    const hasAnyWebCode = Boolean(
      bundleToPreview.html.trim() || bundleToPreview.css.trim() || bundleToPreview.js.trim()
    );
    if (!hasAnyWebCode) {
      setWebPreviewDoc("");
      return;
    }
    const timer = window.setTimeout(() => {
      setWebPreviewDoc(buildWebBundleSrcDoc(bundleToPreview));
    }, 380);
    return () => window.clearTimeout(timer);
  }, [canonicalLang, code, webBundle, enableSlotHelper]);

  const onPracticeMatchChangeRef = useRef(onPracticeMatchChange);
  onPracticeMatchChangeRef.current = onPracticeMatchChange;
  const lastEmittedMatchRef = useRef<string>("");

  const dynamicValuesKey = (dynamicValues || []).filter(Boolean).join("\0");

  // pencocokan skrip dan patokan target kode tetap dipertahankan
  const { matchPercentage, isMatched, slotIssues = [] } = useMemo(() => {
    if (!targetCode) return { matchPercentage: 100, isMatched: true, slotIssues: [] as string[] };
    const values = dynamicValuesKey ? dynamicValuesKey.split("\0") : [];
    return calculateCodeMatch(code, targetCode, values, canonicalLang);
  }, [code, targetCode, dynamicValuesKey, canonicalLang]);

  const slotIssuesKey = slotIssues.join("\0");

  const detectedAdminSlots = useMemo(() => {
    return enableSlotHelper ? extractCustomSlots(code) : [];
  }, [enableSlotHelper, code]);

  const targetHasSlots = useMemo(() => {
    return Boolean(targetCode && hasCustomSlots(targetCode));
  }, [targetCode]);

  const cleanTips = useMemo(() => {
    if (!tips) return "";
    return tips
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&amp;/gi, "&")
      .replace(/\s+/g, " ")
      .trim();
  }, [tips]);

  useEffect(() => {
    const signature = `${isMatched}|${matchPercentage}|${hasRunSuccess}|${slotIssuesKey}|${code}`;
    if (lastEmittedMatchRef.current === signature) return;
    lastEmittedMatchRef.current = signature;

    onPracticeMatchChangeRef.current?.({
      isMatched,
      matchPercentage,
      code,
      hasRunSuccess,
      slotIssues: slotIssuesKey ? slotIssuesKey.split("\0") : [],
    });
  }, [isMatched, matchPercentage, code, hasRunSuccess, slotIssuesKey]);

  // terima log konsol dari iframe pratinjau web secara aman
  useEffect(() => {
    const handlePreviewMessage = (event: MessageEvent) => {
      const payload = event.data;
      if (!payload || payload.source !== "skillora-web-preview") return;
      const level = payload.level === "error" ? "error" : payload.level === "info" ? "info" : "output";
      setTerminalEntries((prev) => [...prev, { type: level, text: String(payload.message || "") }]);
    };
    window.addEventListener("message", handlePreviewMessage);
    return () => window.removeEventListener("message", handlePreviewMessage);
  }, []);

  // diagnostik sintaks lokal non blokir
  const syntaxDiagnostics = useMemo(() => {
    if (canonicalLang === "web") {
      if (activeWebTab === "css") return [];
      const diagLang = activeWebTab === "js" ? "javascript" : "web";
      return analyzeCodeSyntax(activeEditorValue, diagLang);
    }
    return analyzeCodeSyntax(code, canonicalLang);
  }, [code, canonicalLang, activeWebTab, activeEditorValue]);

  const allDiagnostics = useMemo(() => {
    const merged = [...compilerDiagnostics];
    for (const diag of syntaxDiagnostics) {
      if (!merged.some((existing) => existing.line === diag.line && existing.message === diag.message)) {
        merged.push(diag);
      }
    }
    return merged.sort((a, b) => a.line - b.line);
  }, [syntaxDiagnostics, compilerDiagnostics]);

  // gulir otomatis terminal dan fokus ke input jika menunggu jawaban pengguna
  useEffect(() => {
    if (terminalScrollRef.current) {
      terminalScrollRef.current.scrollTop = terminalScrollRef.current.scrollHeight;
    }
    if (isWaitingInput) {
      terminalInputRef.current?.focus();
    }
  }, [terminalEntries, isWaitingInput]);

  // keluar layar penuh dengan tombol esc
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);

  const handleCodeChange = useCallback(
    (nextVal: string) => {
      if (canonicalLang === "web") {
        const nextBundle: WebCodeBundle = {
          ...webBundle,
          [activeWebTab]: nextVal,
        };
        const serialized = serializeWebBundle(nextBundle);
        setCode(serialized);
        onChange?.(serialized);
      } else {
        setCode(nextVal);
        onChange?.(nextVal);
      }
      if (compilerDiagnostics.length > 0) {
        setCompilerDiagnostics([]);
      }
    },
    [canonicalLang, webBundle, activeWebTab, compilerDiagnostics.length, onChange]
  );

  const jumpToLine = useCallback((lineNumber: number) => {
    const view = cmRef.current?.view;
    if (!view) return;
    const clampedLine = Math.min(Math.max(1, lineNumber), view.state.doc.lines);
    const lineInfo = view.state.doc.line(clampedLine);
    view.dispatch({
      selection: { anchor: lineInfo.from },
      scrollIntoView: true,
    });
    view.focus();
  }, []);

  const handleInsertCustomSlot = useCallback(
    (slotType: CustomSlotType) => {
      const defaultExample =
        slotType === "angka" ? "20" : slotType === "bebas" ? "#0f3e2e" : "Nama Lengkap";
      const view = cmRef.current?.view;

      if (!view) {
        const snippet = `{{${slotType}:${defaultExample}}}`;
        const separator = activeEditorValue && !activeEditorValue.endsWith("\n") ? " " : "";
        handleCodeChange(`${activeEditorValue}${separator}${snippet}`);
        return;
      }

      const { from, to } = view.state.selection.main;
      const selectedText = view.state.sliceDoc(from, to);

      let insertText = `{{${slotType}:${defaultExample}}}`;
      if (selectedText && !selectedText.includes("\n")) {
        const quoteMatch = selectedText.match(/^(['"`])([\s\S]*)\1$/);
        if (quoteMatch) {
          const inner = quoteMatch[2].trim() || defaultExample;
          insertText = `${quoteMatch[1]}{{${slotType}:${inner}}}${quoteMatch[1]}`;
        } else {
          insertText = `{{${slotType}:${selectedText.trim() || defaultExample}}}`;
        }
      }

      view.dispatch({
        changes: { from, to, insert: insertText },
        selection: { anchor: from + insertText.length },
      });
      view.focus();
    },
    [activeEditorValue, handleCodeChange]
  );

  // eksekusi akhir setelah input interaktif terkumpul
  const executeFinalProgram = useCallback(
    async (inputsList: string[], isInteractiveMode: boolean, stepsRef: InteractiveInputStep[]) => {
      const cmdLabel = getRunCommandLabel(canonicalLang, resolvedFileName);
      const stdinText = inputsList.join("\n");
      const runnableCode = enableSlotHelper ? resolveSlotExamplesForExecution(code) : code;
      const runnableWebBundle = enableSlotHelper
        ? parseWebBundle(resolveSlotExamplesForExecution(code))
        : webBundle;

      // mode web menggabungkan html css dan js ke iframe sandbox browser
      if (canonicalLang === "web") {
        setTerminalEntries([
          { type: "cmd", text: cmdLabel },
          { type: "info", text: "Merender gabungan index.html, style.css, dan script.js di pratinjau web..." },
        ]);
        setWebPreviewDoc(buildWebBundleSrcDoc(runnableWebBundle));
        setPreviewRenderKey((prev) => prev + 1);
        setActiveBottomTab("preview");
        setHasRunSuccess(true);
        return;
      }

      setIsRunning(true);
      setActiveBottomTab("output");
      setCompilerDiagnostics([]);

      if (!isInteractiveMode) {
        setTerminalEntries([{ type: "cmd", text: cmdLabel }]);
      }

      try {
        // mode python memprioritaskan pyodide wasm di browser
        if (canonicalLang === "python") {
          setExecutionStatusText(
            isPyodideReady() ? "Menjalankan Python..." : "Memuat runtime Python (Pyodide)..."
          );
          try {
            const pyResult = await runPythonWithPyodide(runnableCode, stdinText);
            if (pyResult.error) {
              setHasRunSuccess(false);
              setTerminalEntries((prev) => [
                ...prev,
                ...(pyResult.output ? [{ type: "output" as const, text: pyResult.output }] : []),
                { type: "error" as const, text: pyResult.error || "Terjadi kesalahan eksekusi Python." },
              ]);
              setCompilerDiagnostics(parseCompilerErrors(pyResult.error));
              return;
            }

            const rawOut = pyResult.output || "";
            const cleanedOut = isInteractiveMode
              ? extractFinalProgramOutput(rawOut, stepsRef)
              : rawOut;

            setHasRunSuccess(true);
            setTerminalEntries((prev) => [
              ...prev,
              {
                type: "output",
                text: cleanedOut.trim() ? cleanedOut : "(Program selesai tanpa keluaran teks)",
              },
              { type: "info", text: "Dieksekusi langsung di browser via Pyodide WebAssembly" },
            ]);
            return;
          } catch (pyLoadErr) {
            // lanjutkan ke server cadangan jika cdn pyodide tidak terjangkau
            setTerminalEntries((prev) => [
              ...prev,
              {
                type: "info",
                text:
                  pyLoadErr instanceof Error
                    ? `${pyLoadErr.message}. Beralih ke runner server...`
                    : "Beralih ke runner server...",
              },
            ]);
          }
        }

        // eksekusi melalui server api untuk c++ javascript java atau cadangan python
        setExecutionStatusText("Mengompilasi dan menjalankan...");
        const response = await fetch("/api/code/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            language: canonicalLang,
            code: runnableCode,
            stdin: stdinText,
          }),
        });

        const data = await response.json();

        if (!response.ok || data.error) {
          const errorText = String(data.error || "Gagal menjalankan kode pada server.");
          setHasRunSuccess(false);
          setCompilerDiagnostics(parseCompilerErrors(errorText));
          setTerminalEntries((prev) => [
            ...prev,
            { type: "error", text: errorText },
          ]);
          return;
        }

        const rawOutput = String(data.output || "");
        const displayOutput = isInteractiveMode
          ? extractFinalProgramOutput(rawOutput, stepsRef)
          : rawOutput;

        setHasRunSuccess(true);
        setTerminalEntries((prev) => [
          ...prev,
          {
            type: "output",
            text: displayOutput.trim() ? displayOutput : "(Program selesai tanpa keluaran teks)",
          },
          ...(data.mode === "simulator"
            ? [{ type: "info" as const, text: "Berjalan pada simulator cadangan lokal" }]
            : []),
        ]);
      } catch (networkErr: unknown) {
        const message =
          networkErr instanceof Error ? networkErr.message : "Terjadi kesalahan jaringan saat menjalankan kode.";
        setHasRunSuccess(false);
        setTerminalEntries((prev) => [...prev, { type: "error", text: message }]);
      } finally {
        setIsRunning(false);
        setExecutionStatusText(null);
      }
    },
    [canonicalLang, code, webBundle, resolvedFileName, enableSlotHelper]
  );

  // pemicu utama tombol jalankan kode tanpa memblokir diagnostik heuristik
  const handleRunCode = useCallback(() => {
    if (isRunning) return;
    setIsWaitingInput(false);
    setCollectedInputs([]);
    setCurrentStepIdx(0);

    if (canonicalLang === "web") {
      const hasAnyWebCode = Boolean(
        webBundle.html.trim() || webBundle.css.trim() || webBundle.js.trim()
      );
      if (!hasAnyWebCode) {
        setTerminalEntries([
          { type: "error", text: "Ketiga file (HTML, CSS, JS) masih kosong. Tulis kode terlebih dahulu." },
        ]);
        setActiveBottomTab("output");
        return;
      }
      void executeFinalProgram([], false, []);
      return;
    }

    if (!code.trim()) {
      setTerminalEntries([
        { type: "error", text: "Editor masih kosong. Tulis beberapa baris kode terlebih dahulu." },
      ]);
      setActiveBottomTab("output");
      return;
    }

    const runnableForSteps = enableSlotHelper ? resolveSlotExamplesForExecution(code) : code;
    const steps = parseInteractiveSteps(runnableForSteps, canonicalLang);
    if (steps.length > 0) {
      setInteractiveSteps(steps);
      setCurrentStepIdx(0);
      setCollectedInputs([]);
      setCurrentInputValue("");
      setIsWaitingInput(true);
      setActiveBottomTab("output");
      setTerminalEntries([
        { type: "cmd", text: getRunCommandLabel(canonicalLang, resolvedFileName) },
        {
          type: "info",
          text: `Mode input interaktif aktif (${steps.length} masukan terdeteksi). Ketik nilai lalu tekan Enter.`,
        },
        {
          type: "prompt",
          text:
            steps[0].promptOutput ||
            (steps[0].varName ? `Masukkan nilai ${steps[0].varName}: ` : "Masukkan nilai: "),
        },
      ]);
      return;
    }

    setInteractiveSteps([]);
    void executeFinalProgram([], false, []);
  }, [isRunning, code, canonicalLang, webBundle, resolvedFileName, enableSlotHelper, executeFinalProgram]);

  const handleInteractiveInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isWaitingInput) return;

    const val = currentInputValue;
    const nextCollected = [...collectedInputs, val];
    setCollectedInputs(nextCollected);
    setCurrentInputValue("");

    const nextIdx = currentStepIdx + 1;
    if (nextIdx < interactiveSteps.length) {
      setTerminalEntries((prev) => [
        ...prev,
        { type: "input", text: val },
        {
          type: "prompt",
          text:
            interactiveSteps[nextIdx].promptOutput ||
            (interactiveSteps[nextIdx].varName
              ? `Masukkan nilai ${interactiveSteps[nextIdx].varName}: `
              : "Masukkan nilai: "),
        },
      ]);
      setCurrentStepIdx(nextIdx);
    } else {
      setTerminalEntries((prev) => [...prev, { type: "input", text: val }]);
      setIsWaitingInput(false);
      void executeFinalProgram(nextCollected, true, interactiveSteps);
    }
  };

  const handleResetCode = () => {
    setIsWaitingInput(false);
    setCollectedInputs([]);
    setInteractiveSteps([]);
    setCompilerDiagnostics([]);
    setTerminalEntries([]);
    setWebPreviewDoc("");
    setHasRunSuccess(false);
    setDraftRestored(false);
    if (!disableDraftStorage && typeof window !== "undefined" && draftKeyRef.current) {
      try {
        window.localStorage.removeItem(draftKeyRef.current);
      } catch {
        // abaikan error penghapusan penyimpanan lokal
      }
    }
    setCode(resolvedStarterCode);
    onChange?.(resolvedStarterCode);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeEditorValue);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // abaikan gagal salin jika izin clipboard dibatasi
    }
  };

  // ekstensi codemirror 6 sesuai bahasa dan tab file aktif
  const editorExtensions = useMemo<Extension[]>(() => {
    const langExt = (() => {
      if (canonicalLang === "web") {
        if (activeWebTab === "css") return css();
        if (activeWebTab === "js") return javascript({ jsx: false });
        return html({ autoCloseTags: true, matchClosingTags: true });
      }
      switch (canonicalLang) {
        case "python":
          return python();
        case "javascript":
          return javascript({ jsx: true });
        case "java":
          return java();
        case "cpp":
        default:
          return cpp();
      }
    })();

    const cmLinter = linter(
      (view) => {
        if (canonicalLang === "web" && activeWebTab === "css") {
          return [];
        }
        const text = enableSlotHelper
          ? resolveSlotExamplesForExecution(view.state.doc.toString())
          : view.state.doc.toString();
        const diagLang =
          canonicalLang === "web"
            ? activeWebTab === "js"
              ? "javascript"
              : "web"
            : canonicalLang;
        const combined = [
          ...analyzeCodeSyntax(text, diagLang),
          ...compilerDiagnostics,
        ];
        const result: Diagnostic[] = [];
        const totalLines = view.state.doc.lines;

        for (const item of combined) {
          const safeLine = Math.min(Math.max(1, item.line), totalLines);
          const lineObj = view.state.doc.line(safeLine);
          result.push({
            from: lineObj.from,
            to: Math.max(lineObj.from, lineObj.to),
            severity: item.severity === "error" ? "error" : "warning",
            message: item.message,
          });
        }
        return result;
      },
      { delay: 300 }
    );

    const runShortcutKeymap = Prec.highest(
      keymap.of([
        {
          key: "Mod-Enter",
          run: () => {
            handleRunCode();
            return true;
          },
        },
      ])
    );

    const customTheme = EditorView.theme({
      "&": {
        backgroundColor: "#141414",
        color: "#e2e8f0",
        fontSize: "13.5px",
      },
      ".cm-scroller": {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        lineHeight: "1.65",
      },
      ".cm-gutters": {
        backgroundColor: "#141414",
        borderRight: "1px solid rgba(255, 255, 255, 0.08)",
        color: "#64748b",
      },
      ".cm-activeLine": {
        backgroundColor: "rgba(255, 255, 255, 0.03)",
      },
      ".cm-activeLineGutter": {
        backgroundColor: "rgba(255, 255, 255, 0.06)",
        color: "#cbd5e1",
      },
    });

    return [
      langExt,
      lintGutter(),
      cmLinter,
      runShortcutKeymap,
      EditorView.lineWrapping,
      customTheme,
    ];
  }, [canonicalLang, activeWebTab, compilerDiagnostics, handleRunCode, enableSlotHelper]);

  const highlightedTargetHtml = useMemo(() => {
    if (!targetCode) return "";
    if (canonicalLang === "web") {
      const contentForTab = targetWebBundle[targetWebTab] || "";
      const hlLang = targetWebTab === "js" ? "javascript" : "web";
      return contentForTab.trim()
        ? highlightCodeWithSlotChips(contentForTab.trim(), (txt) => highlightCode(txt, hlLang))
        : "<span class='text-slate-500'>(Tidak ada kode target pada file ini)</span>";
    }
    return highlightCodeWithSlotChips(targetCode.trim(), (txt) =>
      highlightCode(txt, canonicalLang)
    );
  }, [targetCode, canonicalLang, targetWebBundle, targetWebTab]);

  const lineCount = useMemo(
    () => (activeEditorValue ? activeEditorValue.split("\n").length : 1),
    [activeEditorValue]
  );
  const errorCount = allDiagnostics.filter((d) => d.severity === "error").length;
  const warningCount = allDiagnostics.filter((d) => d.severity !== "error").length;
  const consoleLogCount = terminalEntries.filter(
    (entry) => entry.type === "output" || entry.type === "error"
  ).length;

  const webTabDotColor = (tabKey: WebFileTab) => {
    if (tabKey === "html") return "bg-orange-400";
    if (tabKey === "css") return "bg-sky-400";
    return "bg-amber-300";
  };

  const editorShell = (
    <div
      className={`w-full flex flex-col border border-border rounded-2xl overflow-hidden bg-[#141414] text-slate-100 shadow-lg selection:bg-sky-500/35 selection:text-white ${
        isFullscreen ? "fixed inset-4 z-110 h-[calc(100vh-2rem)]" : ""
      }`}
    >
      {/* tajuk atas editor kode */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#1b1b1d] border-b border-white/10">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 mr-1">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <Code2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-xs font-semibold text-white truncate">{title}</span>
            <span className="px-2 py-0.5 rounded-lg bg-white/10 text-[11px] font-medium text-slate-300">
              {resolvedFileName}
            </span>
          </div>
          {draftRestored && (
            <span className="px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/25 text-[11px] font-medium">
              Draf dipulihkan
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* indikator kesesuaian struktur target kode */}
          {targetCode && (
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold border ${
                isMatched
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  : "bg-amber-500/15 text-amber-300 border-amber-500/30"
              }`}
            >
              {isMatched ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Target className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isMatched ? `Struktur Sesuai (${matchPercentage}%)` : `Kesesuaian ${matchPercentage}%`}</span>
            </div>
          )}

          {targetCode && (
            <button
              type="button"
              onClick={() => setShowTargetCode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                showTargetCode
                  ? "bg-white/15 text-white border-white/25"
                  : "bg-white/5 text-slate-300 border-white/10 hover:bg-white/10"
              }`}
              title="Lihat Patokan Kode Target"
            >
              {showTargetCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              Patokan
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowShortcutsModal(true)}
            className="p-1.5 rounded-xl bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10 transition-colors"
            title="Pintasan Keyboard"
          >
            <Keyboard className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleCopyCode}
            className="p-1.5 rounded-xl bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10 transition-colors"
            title={canonicalLang === "web" ? `Salin ${WEB_FILE_TABS.find((t) => t.key === activeWebTab)?.fileName}` : "Salin Kode"}
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={handleResetCode}
            className="p-1.5 rounded-xl bg-white/5 text-slate-300 border border-white/10 hover:bg-rose-500/20 hover:text-rose-300 transition-colors"
            title="Reset Kode ke Awal"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            className="p-1.5 rounded-xl bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10 transition-colors"
            title={isFullscreen ? "Keluar Layar Penuh" : "Mode Layar Penuh"}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={handleRunCode}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs transition-colors disabled:opacity-60"
            title="Jalankan Kode (Ctrl+Enter)"
          >
            {isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{canonicalLang === "web" ? "Jalankan Pratinjau" : "Jalankan"}</span>
          </button>
        </div>
      </div>

      {/* bilah tab 3 file khusus pemrograman web html css js */}
      {canonicalLang === "web" && (
        <div className="flex items-center justify-between gap-2 px-3 pt-2 bg-[#161618] border-b border-white/10">
          <div className="flex items-center gap-1 overflow-x-auto">
            {WEB_FILE_TABS.map((tab) => {
              const isActive = activeWebTab === tab.key;
              const hasContent = Boolean(webBundle[tab.key].trim());
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveWebTab(tab.key)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-t-xl border-t border-x transition-colors shrink-0 ${
                    isActive
                      ? "bg-[#141414] text-white border-white/15 -mb-px"
                      : "bg-transparent text-slate-400 border-transparent hover:text-slate-200 hover:bg-white/5"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${webTabDotColor(tab.key)}`} />
                  <span>{tab.fileName}</span>
                  {hasContent && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/80" title="File berisi kode" />
                  )}
                </button>
              );
            })}
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400 pb-1.5 pr-1">
            <FileCode2 className="w-3.5 h-3.5 text-emerald-400" />
            Ketiga file digabungkan otomatis ke output web di bawah
          </span>
        </div>
      )}

      {/* bilah penyisipan slot kustom khusus mode admin */}
      {enableSlotHelper && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[#171b22] border-b border-white/10 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-slate-300 font-semibold mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
              Bagian Kustom Peserta
            </span>
            <button
              type="button"
              onClick={() => handleInsertCustomSlot("teks")}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-semibold transition-colors"
              title="Tandai teks atau blok kata yang bebas diisi peserta"
            >
              <Plus className="w-3 h-3" />
              Slot Teks
            </button>
            <button
              type="button"
              onClick={() => handleInsertCustomSlot("angka")}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 font-semibold transition-colors"
              title="Tandai bagian angka yang wajib diisi angka oleh peserta"
            >
              <Plus className="w-3 h-3" />
              Slot Angka
            </button>
            <button
              type="button"
              onClick={() => handleInsertCustomSlot("bebas")}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 font-semibold transition-colors"
              title="Tandai nilai bebas seperti warna CSS, tautan, atau atribut"
            >
              <Plus className="w-3 h-3" />
              Slot Bebas
            </button>
          </div>

          <span className="text-[11px] text-slate-400">
            {detectedAdminSlots.length > 0
              ? `${detectedAdminSlots.length} bagian kustom terpasang (${detectedAdminSlots
                  .slice(0, 3)
                  .map((s) => `${s.label} [${s.type}]`)
                  .join(", ")}${detectedAdminSlots.length > 3 ? ", ..." : ""})`
              : "Blok contoh nilai di editor lalu klik tombol slot agar dapat dikustom peserta."}
          </span>
        </div>
      )}

      {/* panel tips opsional dan panel patokan kode target */}
      {cleanTips && (
        <div className="flex items-start gap-2.5 px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-200">
          <Lightbulb className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{cleanTips}</p>
        </div>
      )}

      {showTargetCode && targetCode && (
        <div className="border-b border-white/10 bg-[#101214] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-400">
              Referensi Struktur Kode Target
            </span>
            <div className="flex items-center gap-2">
              {canonicalLang === "web" && (
                <div className="flex items-center gap-1">
                  {WEB_FILE_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setTargetWebTab(tab.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                        targetWebTab === tab.key
                          ? "bg-emerald-600/25 text-emerald-300 border border-emerald-500/30"
                          : "bg-white/5 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {tab.fileName}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => setShowTargetCode(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Tutup
              </button>
            </div>
          </div>
          <pre className="w-full overflow-x-auto rounded-xl bg-[#0b0d0f] border border-white/10 p-3 text-xs font-mono leading-relaxed text-slate-200">
            <code dangerouslySetInnerHTML={{ __html: highlightedTargetHtml }} />
          </pre>
          {targetHasSlots && (
            <p className="text-[11px] text-slate-400">
              Bagian bertanda [Teks], [Angka], atau [Bebas] pada patokan wajib diganti dengan data Anda sendiri sesuai jenis formatnya.
            </p>
          )}
        </div>
      )}

      {/* area utama codemirror 6 */}
      <div className={`w-full relative bg-[#141414] ${isFullscreen ? "flex-1 min-h-0 overflow-auto" : ""}`}>
        <CodeMirror
          ref={cmRef}
          value={activeEditorValue}
          height={isFullscreen ? "100%" : "440px"}
          theme={vscodeDark}
          extensions={editorExtensions}
          onChange={handleCodeChange}
          placeholder={
            canonicalLang === "web"
              ? activeWebTab === "html"
                ? "<!-- Tulis struktur HTML di index.html -->"
                : activeWebTab === "css"
                ? "/* Tulis gaya CSS di style.css */"
                : "// Tulis logika JavaScript di script.js"
              : undefined
          }
          basicSetup={{
            lineNumbers: true,
            highlightActiveLineGutter: true,
            highlightActiveLine: true,
            foldGutter: true,
            bracketMatching: true,
            closeBrackets: true,
            autocompletion: true,
            history: true,
            indentOnInput: true,
            highlightSelectionMatches: true,
            searchKeymap: true,
            tabSize: canonicalLang === "web" || canonicalLang === "javascript" ? 2 : 4,
          }}
        />
      </div>

      {/* bilah ringkasan diagnostik dan jumlah baris */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 bg-[#18181b] border-t border-b border-white/10 text-xs">
        <div className="flex items-center gap-2">
          {allDiagnostics.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowDiagnosticsList((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 font-medium ${
                errorCount > 0 ? "text-rose-400" : "text-amber-300"
              }`}
            >
              {errorCount > 0 ? (
                <XCircle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {errorCount > 0 ? `${errorCount} indikasi error` : `${warningCount} peringatan`} (klik untuk daftar)
              </span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              Sintaks bersih
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-slate-400 font-medium">
          {executionStatusText && <span className="text-sky-300">{executionStatusText}</span>}
          <span>
            {lineCount} baris · {activeEditorValue.length} karakter
          </span>
        </div>
      </div>

      {targetCode && !isMatched && slotIssues.length > 0 && code.trim().length > 0 && (
        <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-200 space-y-1">
          {slotIssues.slice(0, 2).map((issue, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>{issue}</span>
            </div>
          ))}
        </div>
      )}

      {showDiagnosticsList && allDiagnostics.length > 0 && (
        <div className="max-h-36 overflow-y-auto bg-[#121214] border-b border-white/10 divide-y divide-white/5">
          {allDiagnostics.map((diag, index) => (
            <button
              key={`${diag.line}-${index}`}
              type="button"
              onClick={() => jumpToLine(diag.line)}
              className="w-full text-left px-4 py-2 flex items-center gap-2.5 text-xs hover:bg-white/5 transition-colors"
            >
              <span
                className={`px-2 py-0.5 rounded-lg font-semibold shrink-0 ${
                  diag.severity === "error"
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                Baris {diag.line}
              </span>
              <span className="text-slate-200">{diag.message}</span>
            </button>
          ))}
        </div>
      )}

      {/* panel keluaran terminal dan pratinjau web */}
      <div className="w-full flex flex-col bg-[#0d0d0f]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[#161618] border-b border-white/10">
          <div className="flex items-center gap-1.5">
            {canonicalLang === "web" && (
              <button
                type="button"
                onClick={() => setActiveBottomTab("preview")}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold transition-colors ${
                  activeBottomTab === "preview"
                    ? "bg-emerald-600/25 text-emerald-300 border border-emerald-500/30"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                Output Tampilan Web
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveBottomTab("output")}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold transition-colors ${
                activeBottomTab === "output"
                  ? "bg-white/10 text-white border border-white/15"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <TerminalIcon className="w-3.5 h-3.5" />
              <span>{canonicalLang === "web" ? "Konsol Browser" : "Terminal Keluaran"}</span>
              {canonicalLang === "web" && consoleLogCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                  {consoleLogCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {canonicalLang === "web" && activeBottomTab === "preview" && (
              <button
                type="button"
                onClick={handleRunCode}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-white"
                title="Muat Ulang Pratinjau Web"
              >
                <RefreshCw className="w-3 h-3" />
                Muat Ulang
              </button>
            )}
            {terminalEntries.length > 0 && activeBottomTab === "output" && (
              <button
                type="button"
                onClick={() => {
                  setTerminalEntries([]);
                  setIsWaitingInput(false);
                }}
                className="text-xs font-medium text-slate-400 hover:text-slate-200"
              >
                Bersihkan
              </button>
            )}
          </div>
        </div>

        {activeBottomTab === "preview" && canonicalLang === "web" ? (
          <div className="w-full h-80 bg-white">
            {webPreviewDoc ? (
              <iframe
                key={previewRenderKey}
                title="Output Tampilan Web (HTML, CSS, JS)"
                srcDoc={webPreviewDoc}
                sandbox="allow-scripts"
                className="w-full h-full border-0 bg-white"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-[#0d0d0f] text-slate-400 text-xs gap-2 p-6 text-center">
                <Globe className="w-6 h-6 text-slate-500" />
                <p>
                  Tulis kode pada tab index.html, style.css, atau script.js, lalu klik Jalankan Pratinjau atau tekan Ctrl+Enter.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div
            ref={terminalScrollRef}
            className="w-full min-h-[140px] max-h-60 overflow-y-auto p-4 font-mono text-xs leading-relaxed space-y-1.5"
          >
            {terminalEntries.length === 0 ? (
              <div className="text-slate-500 select-none">
                {canonicalLang === "web"
                  ? "Keluaran console.log(), console.warn(), dan galat script.js akan muncul di sini..."
                  : "Klik Jalankan atau tekan Ctrl+Enter untuk mengeksekusi program..."}
              </div>
            ) : (
              terminalEntries.map((entry, idx) => {
                if (entry.type === "cmd") {
                  return (
                    <div key={idx} className="text-emerald-400 font-semibold">
                      {entry.text}
                    </div>
                  );
                }
                if (entry.type === "prompt") {
                  return (
                    <div key={idx} className="text-sky-300">
                      {entry.text}
                    </div>
                  );
                }
                if (entry.type === "input") {
                  return (
                    <div key={idx} className="text-amber-300 pl-2">
                      &gt; {entry.text}
                    </div>
                  );
                }
                if (entry.type === "error") {
                  return (
                    <pre
                      key={idx}
                      className="whitespace-pre-wrap text-rose-400 bg-rose-500/10 p-2.5 rounded-xl border border-rose-500/20"
                    >
                      {entry.text}
                    </pre>
                  );
                }
                if (entry.type === "info") {
                  return (
                    <div key={idx} className="text-slate-400 italic text-[11px]">
                      {entry.text}
                    </div>
                  );
                }
                return (
                  <pre key={idx} className="whitespace-pre-wrap text-slate-100">
                    {entry.text}
                  </pre>
                );
              })
            )}

            {isWaitingInput && (
              <form onSubmit={handleInteractiveInputSubmit} className="flex items-center gap-2 pt-1">
                <span className="text-emerald-400 font-semibold">&gt;</span>
                <input
                  ref={terminalInputRef}
                  type="text"
                  value={currentInputValue}
                  onChange={(e) => setCurrentInputValue(e.target.value)}
                  placeholder="Ketik masukan lalu tekan Enter..."
                  className="flex-1 bg-white/5 border border-emerald-500/40 rounded-lg px-2.5 py-1 text-slate-100 outline-none focus:border-emerald-400 font-mono text-xs"
                />
                <button
                  type="submit"
                  className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500"
                  title="Kirim Input"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {isFullscreen && isMounted ? createPortal(editorShell, document.body) : editorShell}

      {/* modal pintasan keyboard editor kode */}
      {isMounted &&
        showShortcutsModal &&
        createPortal(
          <div className="fixed inset-0 z-120 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div className="w-full max-w-md bg-card border border-border rounded-2xl shadow-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-foreground">Pintasan Keyboard Editor</h3>
                <button
                  type="button"
                  onClick={() => setShowShortcutsModal(false)}
                  className="p-1.5 rounded-xl text-muted-foreground hover:bg-muted"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                {[
                  { keyLabel: "Ctrl + Enter", desc: "Jalankan kode atau muat ulang pratinjau web" },
                  { keyLabel: "Ctrl + F", desc: "Cari atau ganti teks di dalam editor" },
                  { keyLabel: "Ctrl + Z / Ctrl + Y", desc: "Batalkan atau ulangi suntingan" },
                  { keyLabel: "Ctrl + /", desc: "Komentari atau buka komentar baris" },
                  { keyLabel: "Tab / Shift + Tab", desc: "Geser indentasi kode ke kanan atau kiri" },
                  { keyLabel: "Esc", desc: "Keluar dari mode layar penuh" },
                ].map((item) => (
                  <div
                    key={item.keyLabel}
                    className="flex items-center justify-between py-2 px-3 rounded-xl bg-muted/40 border border-border"
                  >
                    <span className="text-muted-foreground">{item.desc}</span>
                    <span className="px-2.5 py-1 rounded-lg bg-background border border-border font-semibold text-foreground shrink-0 ml-3">
                      {item.keyLabel}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowShortcutsModal(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  Mengerti
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
