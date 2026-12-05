export interface WebCodeBundle {
  html: string;
  css: string;
  js: string;
}

export type WebFileTab = "html" | "css" | "js";

export const WEB_FILE_TABS: Array<{
  key: WebFileTab;
  fileName: string;
  shortLabel: string;
}> = [
  { key: "html", fileName: "index.html", shortLabel: "HTML" },
  { key: "css", fileName: "style.css", shortLabel: "CSS" },
  { key: "js", fileName: "script.js", shortLabel: "JS" },
];

const HTML_MARKER = "<!-- @file:index.html -->";
const CSS_MARKER = "<!-- @file:style.css -->";
const JS_MARKER = "<!-- @file:script.js -->";

export function isWebBundleString(raw?: string | null): boolean {
  if (!raw) return false;
  return (
    raw.includes(HTML_MARKER) ||
    raw.includes(CSS_MARKER) ||
    raw.includes(JS_MARKER)
  );
}

export function parseWebBundle(raw?: string | null): WebCodeBundle {
  if (!raw || !raw.trim()) {
    return { html: "", css: "", js: "" };
  }

  if (!isWebBundleString(raw)) {
    return { html: raw, css: "", js: "" };
  }

  const normalized = raw.replace(/\r\n/g, "\n");
  const rawMarkers: Array<{ key: WebFileTab; index: number; len: number }> = [
    { key: "html", index: normalized.indexOf(HTML_MARKER), len: HTML_MARKER.length },
    { key: "css", index: normalized.indexOf(CSS_MARKER), len: CSS_MARKER.length },
    { key: "js", index: normalized.indexOf(JS_MARKER), len: JS_MARKER.length },
  ];
  const markers = rawMarkers
    .filter((item) => item.index !== -1)
    .sort((a, b) => a.index - b.index);

  const bundle: WebCodeBundle = { html: "", css: "", js: "" };

  for (let i = 0; i < markers.length; i++) {
    const current = markers[i];
    const next = markers[i + 1];
    const start = current.index + current.len;
    const end = next ? next.index : normalized.length;
    const content = normalized.slice(start, end).replace(/^\n/, "").replace(/\n$/, "");
    bundle[current.key] = content;
  }

  return bundle;
}

export function serializeWebBundle(bundle: WebCodeBundle): string {
  const htmlText = bundle.html || "";
  const cssText = bundle.css || "";
  const jsText = bundle.js || "";

  if (!htmlText.trim() && !cssText.trim() && !jsText.trim()) {
    return "";
  }

  return [
    HTML_MARKER,
    htmlText,
    CSS_MARKER,
    cssText,
    JS_MARKER,
    jsText,
  ].join("\n");
}

export function buildWebBundleSrcDoc(bundle: WebCodeBundle): string {
  const htmlPart = (bundle.html || "").trim();
  const cssPart = (bundle.css || "").trim();
  const jsPart = (bundle.js || "").trim();

  const consoleBridgeScript = `<script>
(function(){
  function send(level, args){
    try {
      var text = Array.prototype.slice.call(args).map(function(item){
        if (typeof item === 'object' && item !== null) {
          try { return JSON.stringify(item, null, 2); } catch(e) { return String(item); }
        }
        return String(item);
      }).join(' ');
      window.parent.postMessage({ source: 'skillora-web-preview', level: level, message: text }, '*');
    } catch(e) {}
  }
  var origLog = console.log;
  var origWarn = console.warn;
  var origErr = console.error;
  console.log = function(){ send('output', arguments); origLog.apply(console, arguments); };
  console.warn = function(){ send('info', arguments); origWarn.apply(console, arguments); };
  console.error = function(){ send('error', arguments); origErr.apply(console, arguments); };
  window.addEventListener('error', function(ev){
    send('error', [ev.message + (ev.lineno ? ' (baris ' + ev.lineno + ')' : '')]);
  });
  window.addEventListener('unhandledrejection', function(ev){
    send('error', ['Unhandled Promise Rejection ' + String(ev.reason || '')]);
  });
})();
</script>`;

  const styleBlock = cssPart ? `<style>\n${cssPart}\n</style>` : "";
  const scriptBlock = jsPart ? `<script>\n${jsPart}\n</script>` : "";

  const hasDocShell = /<!doctype|<html/i.test(htmlPart);
  if (hasDocShell) {
    let result = htmlPart;
    if (/<head[^>]*>/i.test(result)) {
      result = result.replace(
        /<head[^>]*>/i,
        (match) => `${match}\n${consoleBridgeScript}\n${styleBlock}`
      );
    } else {
      result = `${consoleBridgeScript}\n${styleBlock}\n${result}`;
    }

    if (/<\/body>/i.test(result)) {
      result = result.replace(/<\/body>/i, `${scriptBlock}\n</body>`);
    } else {
      result = `${result}\n${scriptBlock}`;
    }
    return result;
  }

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${consoleBridgeScript}
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background-color: #ffffff;
      color: #0f172a;
      line-height: 1.6;
    }
  </style>
  ${styleBlock}
</head>
<body>
${htmlPart}
${scriptBlock}
</body>
</html>`;
}
