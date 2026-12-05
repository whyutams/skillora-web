// utilitas pembuat kerangka kode wajib placeholder dinamis dan validator kecocokan latihan pemrograman

import {
  CustomSlotType,
  hasCustomSlots,
  hasUnfilledCustomSlots,
} from "./customCodeSlots";

// fungsi pembuat target kode acuan yang harus ditulis ulang oleh peserta
export function getTargetPracticeCode(
  language?: string,
  existingStarterCode?: string,
  topicTitle?: string,
  rawContent?: string,
  studentName?: string
): string {
  const displayName = studentName?.trim() || "Mahasiswa";

  // jika admin menyetel starter code khusus dengan placeholder nama dinamis
  if (existingStarterCode && existingStarterCode.trim().length > 0) {
    let replaced = existingStarterCode.trim();
    replaced = replaced.replace(/{{\s*(?:name|nama)\s*}}/gi, displayName);
    replaced = replaced.replace(/\[\s*(?:nama anda|tulis nama anda di sini|nama)\s*\]/gi, displayName);
    return replaced + "\n";
  }

  const lang = (language || "").toLowerCase();
  const title = (topicTitle || "").toLowerCase();
  const content = (rawContent || "").toLowerCase();

  // bahasa c++ atau c
  if (
    lang === "cpp" ||
    lang === "c" ||
    lang === "c++" ||
    title.includes("c++") ||
    title.includes("cpp") ||
    content.includes("#include")
  ) {
    return `#include <iostream>
using namespace std;

int main() {
    cout << "Halo, nama saya " << "${displayName}" << "!" << endl;
    cout << "Saya sedang belajar dasar pemrograman di Skillora." << endl;
    return 0;
}
`;
  }

  // bahasa python
  if (
    lang === "python" ||
    lang === "py" ||
    title.includes("python") ||
    content.includes("def ")
  ) {
    return `def main():
    nama = "${displayName}"
    print(f"Halo, nama saya {nama}!")
    print("Selamat belajar pemrograman di Skillora.")

if __name__ == "__main__":
    main()
`;
  }

  // web html css dan javascript
  if (
    lang === "web" ||
    lang === "html" ||
    title.includes("html") ||
    title.includes("web") ||
    content.includes("<html") ||
    content.includes("<!doctype")
  ) {
    return `<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Praktik Web - ${displayName}</title>
    <style>
        body {
            font-family: sans-serif;
            margin: 20px;
        }
    </style>
</head>
<body>
    <h1>Halo, saya ${displayName}</h1>
    <p>Selamat datang di platform pembelajaran Skillora.</p>
</body>
</html>
`;
  }

  // bahasa javascript murni
  if (
    lang === "javascript" ||
    lang === "js" ||
    title.includes("javascript") ||
    title.includes("node")
  ) {
    return `function main() {
    const nama = "${displayName}";
    console.log("Halo, nama saya " + nama + "!");
    console.log("Selamat belajar pemrograman di Skillora.");
}

main();
`;
  }

  // bahasa java
  if (lang === "java" || title.includes("java")) {
    return `public class Main {
    public static void main(String[] args) {
        System.out.println("Halo, nama saya ${displayName}!");
        System.out.println("Selamat belajar pemrograman di Skillora.");
    }
}
`;
  }

  // default kerangka cpp umum
  return `#include <iostream>
using namespace std;

int main() {
    cout << "Halo, nama saya " << "${displayName}" << "!" << endl;
    cout << "Saya sedang belajar dasar pemrograman di Skillora." << endl;
    return 0;
}
`;
}

// fungsi pembuat kerangka kode awal placeholder di dalam editor
export function getStarterCodePlaceholder(
  language?: string,
  existingStarterCode?: string,
  topicTitle?: string,
  rawContent?: string,
  studentName?: string
): string {
  // jika admin menyetel starter code khusus gunakan starter code tersebut
  if (existingStarterCode && existingStarterCode.trim().length > 0) {
    let codeStr = existingStarterCode.trim();
    codeStr = codeStr.replace(/{{\s*(?:name|nama)\s*}}/gi, "[Tuliskan Nama Anda Di Sini]");
    return codeStr + "\n";
  }

  const lang = (language || "").toLowerCase();
  const title = (topicTitle || "").toLowerCase();
  const content = (rawContent || "").toLowerCase();

  // bahasa c++ atau c
  if (
    lang === "cpp" ||
    lang === "c" ||
    lang === "c++" ||
    title.includes("c++") ||
    title.includes("cpp") ||
    content.includes("#include")
  ) {
    return `#include <iostream>
using namespace std;

int main() {
    // tuliskan ulang baris kode di bawah ini dan isi dengan nama anda
    cout << "Halo, nama saya " << "[Tuliskan Nama Anda Di Sini]" << "!" << endl;
    cout << "Saya sedang belajar dasar pemrograman di Skillora." << endl;
    return 0;
}
`;
  }

  // bahasa python
  if (
    lang === "python" ||
    lang === "py" ||
    title.includes("python") ||
    content.includes("def ")
  ) {
    return `# tuliskan ulang kode program berikut dan isi nilai nama anda sendiri
def main():
    nama = "[Tuliskan Nama Anda Di Sini]"
    print(f"Halo, nama saya {nama}!")
    print("Selamat belajar pemrograman di Skillora.")

if __name__ == "__main__":
    main()
`;
  }

  // web html css dan javascript
  if (
    lang === "web" ||
    lang === "html" ||
    title.includes("html") ||
    title.includes("web") ||
    content.includes("<html") ||
    content.includes("<!doctype")
  ) {
    return `<!-- @file:index.html -->
<div class="kartu">
  <h1 id="judul">Halo, saya [Tuliskan Nama Anda Di Sini]</h1>
  <p>Selamat datang di kelas dasar pemrograman web Skillora.</p>
  <button id="tombol-sapa">Sapa Sekarang</button>
</div>
<!-- @file:style.css -->
.kartu {
  max-width: 480px;
  padding: 20px;
  border-radius: 16px;
  border: 1px solid #e2e8f0;
  background-color: #f8fafc;
}
#tombol-sapa {
  margin-top: 12px;
  padding: 8px 16px;
  border: none;
  border-radius: 10px;
  background-color: #0f3e2e;
  color: #ffffff;
  cursor: pointer;
}
<!-- @file:script.js -->
const tombol = document.getElementById("tombol-sapa");
if (tombol) {
  tombol.addEventListener("click", () => {
    console.log("Tombol berhasil diklik!");
  });
}
`;
  }

  // bahasa javascript murni
  if (
    lang === "javascript" ||
    lang === "js" ||
    title.includes("javascript") ||
    title.includes("node")
  ) {
    return `// tuliskan ulang fungsi berikut dan cantumkan nama anda sendiri
function main() {
    const nama = "[Tuliskan Nama Anda Di Sini]";
    console.log("Halo, nama saya " + nama + "!");
    console.log("Selamat belajar pemrograman di Skillora.");
}

main();
`;
  }

  // bahasa java
  if (lang === "java" || title.includes("java")) {
    return `public class Main {
    public static void main(String[] args) {
        // tuliskan ulang baris output berikut dan cantumkan nama anda
        System.out.println("Halo, nama saya [Tuliskan Nama Anda Di Sini]!");
        System.out.println("Selamat belajar pemrograman di Skillora.");
    }
}
`;
  }

  // default kerangka cpp umum
  return `#include <iostream>
using namespace std;

int main() {
    // tuliskan ulang baris kode di bawah ini dan isi dengan nama anda
    cout << "Halo, nama saya " << "[Tuliskan Nama Anda Di Sini]" << "!" << endl;
    cout << "Saya sedang belajar dasar pemrograman di Skillora." << endl;
    return 0;
}
`;
}

interface OutsideSlotMeta {
  type: CustomSlotType;
  label: string;
}

interface StringSlotMeta {
  regex: RegExp;
  slots: OutsideSlotMeta[];
  rawString: string;
}

interface TokenizeContext {
  outsideSlots: OutsideSlotMeta[];
  stringSlots: StringSlotMeta[];
  isWebLike: boolean;
}

const SLOT_INLINE_REGEX = /\{\{\s*(teks|angka|bebas)\s*:([^}]+?)\s*\}\}/gi;

function escapeRegexLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildStringSlotSpec(rawString: string): StringSlotMeta {
  const inner = rawString.slice(1, -1);
  const regex = new RegExp(SLOT_INLINE_REGEX.source, "gi");
  const slots: OutsideSlotMeta[] = [];
  let pattern = "^";
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(inner)) !== null) {
    const literalBefore = inner.slice(lastIndex, match.index);
    if (literalBefore) {
      pattern += escapeRegexLiteral(literalBefore).replace(/\s+/g, "\\s+");
    }
    const slotType = match[1].toLowerCase() as CustomSlotType;
    const slotLabel = match[2].trim();
    slots.push({ type: slotType, label: slotLabel });

    if (slotType === "angka") {
      pattern += "(-?\\d+(?:\\.\\d+)?)";
    } else {
      pattern += "(.+?)";
    }
    lastIndex = match.index + match[0].length;
  }

  const tail = inner.slice(lastIndex);
  if (tail) {
    pattern += escapeRegexLiteral(tail).replace(/\s+/g, "\\s+");
  }
  pattern += "$";

  return {
    regex: new RegExp(pattern, "i"),
    slots,
    rawString,
  };
}

function validateStringAgainstSlotSpec(
  writtenToken: string,
  spec: StringSlotMeta
): { ok: boolean; reason?: string } {
  if (!/^["'`][\s\S]*["'`]$/.test(writtenToken)) {
    const first = spec.slots[0];
    return {
      ok: false,
      reason: first
        ? `Bagian [${first.type}: ${first.label}] harus berupa teks di dalam tanda kutip.`
        : "Format string tidak sesuai patokan.",
    };
  }

  const inner = writtenToken.slice(1, -1).trim();
  if (!inner) {
    const first = spec.slots[0];
    return {
      ok: false,
      reason: first
        ? `Bagian [${first.type}: ${first.label}] tidak boleh dibiarkan kosong.`
        : "Nilai string tidak boleh kosong.",
    };
  }

  const matched = inner.match(spec.regex);
  if (!matched) {
    const hasAngka = spec.slots.find((s) => s.type === "angka");
    if (hasAngka) {
      return {
        ok: false,
        reason: `Bagian [Angka: ${hasAngka.label}] wajib diisi angka yang valid.`,
      };
    }
    const first = spec.slots[0];
    return {
      ok: false,
      reason: first
        ? `Isi teks pada bagian [${first.type}: ${first.label}] belum sesuai format patokan.`
        : "Isi string belum sesuai format patokan.",
    };
  }

  for (let i = 0; i < spec.slots.length; i++) {
    const cap = (matched[i + 1] || "").trim();
    const slot = spec.slots[i];
    if (!cap) {
      return {
        ok: false,
        reason: `Bagian [${slot.type}: ${slot.label}] tidak boleh kosong.`,
      };
    }
    if (slot.type === "angka" && !/^-?\d+(?:\.\d+)?$/.test(cap)) {
      return {
        ok: false,
        reason: `Bagian [Angka: ${slot.label}] wajib berisi angka (ditemukan "${cap}").`,
      };
    }
  }

  return { ok: true };
}

function detectWebLikeCode(code: string, language?: string): boolean {
  const lang = (language || "").toLowerCase();
  if (lang === "web" || lang === "html" || lang === "css") return true;
  return (
    code.includes("<!-- @file:") ||
    /<\/?(?:html|head|body|div|h1|p|style|script)\b/i.test(code)
  );
}

function tokenizeCodeForMatching(
  code: string,
  dynamicValues: string[] = [],
  isTarget = false,
  ctx?: TokenizeContext
): string[] {
  if (!code) return [];

  const isWebLike = ctx?.isWebLike ?? detectWebLikeCode(code);

  // bersihkan komentar html dan komentar c atau javascript sebelum masking string
  let clean = code
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/g, "$1");

  // simpan string literal sementara agar tidak terpecah saat tokenisasi spasi atau tanda baca
  const maskedStrings: string[] = [];
  const stringRegex = /"([^"\\]|\\.)*"|'([^'\\]|\\.)*'|`([^`\\]|\\.)*`/g;

  clean = clean.replace(stringRegex, (strMatch) => {
    const rawInside = strMatch.slice(1, -1).trim();
    let finalToken = strMatch;

    if (!rawInside) {
      finalToken = '""';
    } else if (isTarget && new RegExp(SLOT_INLINE_REGEX.source, "i").test(rawInside) && ctx) {
      const idx = ctx.stringSlots.length;
      ctx.stringSlots.push(buildStringSlotSpec(strMatch));
      finalToken = `__STR_SLOT_${idx}__`;
    } else {
      const isDynamic =
        dynamicValues.some(
          (val) =>
            val &&
            (rawInside.toLowerCase().includes(val.toLowerCase()) ||
              val.toLowerCase().includes(rawInside.toLowerCase()))
        ) || /nama|name|placeholder|tulis|anda/i.test(rawInside);

      if (isDynamic) {
        finalToken = '"__DYNAMIC_VALUE__"';
      }
    }

    const maskIdx = maskedStrings.length;
    maskedStrings.push(finalToken);
    return ` __MASKED_STR_${maskIdx}__ `;
  });

  // bersihkan komentar baris python selain mode web dan direktif c++
  if (!isWebLike) {
    clean = clean.replace(
      /(^|\s)#(?!(?:include|define|ifdef|ifndef|if|elif|else|endif|pragma)\b)[^\n]*/g,
      "$1"
    );
  }

  // ganti slot kustom di luar string pada patokan target menjadi token jangkar khusus
  if (isTarget && ctx) {
    clean = clean.replace(
      new RegExp(SLOT_INLINE_REGEX.source, "gi"),
      (_full, rawType: string, rawLabel: string) => {
        const idx = ctx.outsideSlots.length;
        ctx.outsideSlots.push({
          type: rawType.toLowerCase() as CustomSlotType,
          label: rawLabel.trim(),
        });
        return ` __OUT_SLOT_${idx}__ `;
      }
    );
  }

  const rawTokens = clean
    .replace(/([{}()\[\];,\.<>+\-*\/%=!&|^~:])/g, " $1 ")
    .split(/\s+/)
    .filter(Boolean);

  // kembalikan token string literal yang sempat di-mask
  return rawTokens.map((tok) => {
    const maskMatch = tok.match(/^__MASKED_STR_(\d+)__$/);
    if (maskMatch) {
      return maskedStrings[Number(maskMatch[1])];
    }
    return tok;
  });
}

function smartJoinCapturedTokens(tokens: string[]): string {
  return tokens
    .join(" ")
    .replace(/(\d)\s*\.\s*(\d)/g, "$1.$2")
    .replace(/^-\s+(\d)/, "-$1")
    .trim();
}

function formatSlotPrefix(type: CustomSlotType): string {
  if (type === "angka") return "Angka";
  if (type === "bebas") return "Bebas";
  return "Teks";
}

// hitung persentase kesesuaian penulisan ulang kode peserta terhadap target acuan
export function calculateCodeMatch(
  writtenCode: string,
  targetCode: string,
  dynamicValues: string[] = [],
  language?: string
): { matchPercentage: number; isMatched: boolean; slotIssues?: string[] } {
  if (!targetCode || !targetCode.trim()) {
    return { matchPercentage: 100, isMatched: true, slotIssues: [] };
  }

  const isWebLike = detectWebLikeCode(targetCode, language) || detectWebLikeCode(writtenCode, language);
  const ctx: TokenizeContext = {
    outsideSlots: [],
    stringSlots: [],
    isWebLike,
  };

  const targetTokens = tokenizeCodeForMatching(targetCode, dynamicValues, true, ctx);
  const writtenTokens = tokenizeCodeForMatching(writtenCode, dynamicValues, false, ctx);

  if (targetTokens.length === 0) {
    return { matchPercentage: 100, isMatched: true, slotIssues: [] };
  }

  if (writtenTokens.length === 0) {
    return { matchPercentage: 0, isMatched: false, slotIssues: [] };
  }

  // pastikan peserta telah mengganti placeholder nama maupun slot kustom dengan data aktual
  const hasUnfilledLegacy = /\[\s*tuliskan nama anda di sini\s*\]/i.test(writtenCode);
  const hasUnfilledCustom = hasCustomSlots(targetCode) && hasUnfilledCustomSlots(writtenCode);
  if (hasUnfilledLegacy || hasUnfilledCustom) {
    return {
      matchPercentage: 40,
      isMatched: false,
      slotIssues: hasUnfilledCustom
        ? ["Masih ada penanda slot kustom yang belum diganti dengan data Anda sendiri."]
        : [],
    };
  }

  const slotIssues: string[] = [];
  let matchedCount = 0;
  let searchIdx = 0;

  for (let t = 0; t < targetTokens.length; t++) {
    const targetToken = targetTokens[t];

    // evaluasi slot kustom di luar tanda kutip dengan teknik batas jangkar berikutnya
    const outsideMatch = targetToken.match(/^__OUT_SLOT_(\d+)__$/);
    if (outsideMatch) {
      const slot = ctx.outsideSlots[Number(outsideMatch[1])];
      let anchorToken: string | undefined;
      for (let a = t + 1; a < targetTokens.length; a++) {
        if (!/^__(?:OUT|STR)_SLOT_\d+__$/.test(targetTokens[a])) {
          anchorToken = targetTokens[a];
          break;
        }
      }

      if (searchIdx >= writtenTokens.length) {
        slotIssues.push(`Bagian [${formatSlotPrefix(slot.type)}: ${slot.label}] belum diisi.`);
        continue;
      }

      let captureEnd = Math.min(writtenTokens.length, searchIdx + 1);
      if (anchorToken) {
        const windowLimit = Math.min(writtenTokens.length, searchIdx + 24);
        let foundAnchorIdx = -1;
        for (let w = searchIdx; w < windowLimit; w++) {
          if (writtenTokens[w] === anchorToken) {
            foundAnchorIdx = w;
            break;
          }
        }
        if (foundAnchorIdx !== -1) {
          captureEnd = foundAnchorIdx;
        } else {
          slotIssues.push(
            `Struktur setelah bagian [${formatSlotPrefix(slot.type)}: ${slot.label}] tidak sesuai patokan.`
          );
          continue;
        }
      }

      const capturedSlice = writtenTokens.slice(searchIdx, captureEnd);
      const capturedText = smartJoinCapturedTokens(capturedSlice);

      if (!capturedSlice.length || !capturedText) {
        slotIssues.push(`Bagian [${formatSlotPrefix(slot.type)}: ${slot.label}] tidak boleh kosong.`);
        searchIdx = captureEnd;
        continue;
      }

      if (slot.type === "angka" && !/^-?\d+(?:\.\d+)?$/.test(capturedText)) {
        slotIssues.push(
          `Bagian [Angka: ${slot.label}] wajib diisi angka yang valid (ditemukan "${capturedText}").`
        );
        searchIdx = captureEnd;
        continue;
      }

      matchedCount++;
      searchIdx = captureEnd;
      continue;
    }

    // evaluasi slot kustom di dalam literal string
    const strSlotMatch = targetToken.match(/^__STR_SLOT_(\d+)__$/);
    if (strSlotMatch) {
      const spec = ctx.stringSlots[Number(strSlotMatch[1])];
      let foundValidString = false;
      let latestReason: string | undefined;

      for (let w = searchIdx; w < Math.min(writtenTokens.length, searchIdx + 6); w++) {
        const writtenToken = writtenTokens[w];
        if (/^["'`][\s\S]*["'`]$/.test(writtenToken)) {
          const check = validateStringAgainstSlotSpec(writtenToken, spec);
          if (check.ok) {
            matchedCount++;
            searchIdx = w + 1;
            foundValidString = true;
            break;
          } else {
            latestReason = check.reason;
          }
        }
      }

      if (!foundValidString && latestReason) {
        slotIssues.push(latestReason);
      }
      continue;
    }

    // pencocokan token struktural standar dalam rentang jendela kursor
    for (let w = searchIdx; w < Math.min(writtenTokens.length, searchIdx + 6); w++) {
      const writtenToken = writtenTokens[w];
      const tokenMatches =
        writtenToken === targetToken ||
        (targetToken === '"__DYNAMIC_VALUE__"' && /^["'`][\s\S]*["'`]$/.test(writtenToken));

      if (tokenMatches) {
        matchedCount++;
        searchIdx = w + 1;
        break;
      }
    }
  }

  const uniqueIssues = Array.from(new Set(slotIssues));
  const ratio = matchedCount / targetTokens.length;
  const matchPercentage = Math.min(100, Math.round(ratio * 100));
  const isMatched = matchPercentage >= 80 && uniqueIssues.length === 0;

  return { matchPercentage, isMatched, slotIssues: uniqueIssues };
}
