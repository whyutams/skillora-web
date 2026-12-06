export type CustomSlotType = "teks" | "angka" | "bebas";

export interface ParsedCustomSlot {
  raw: string;
  type: CustomSlotType;
  label: string;
  start: number;
  end: number;
}

const CUSTOM_SLOT_REGEX = /\{\{\s*(teks|angka|bebas)\s*:([^}]+?)\s*\}\}/gi;
const UNFILLED_BRACKET_SLOT_REGEX = /\[\s*(?:teks|angka|bebas)\s*:[^\]]*\]/i;

function escapeHtmlBasic(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatSlotTypeTitle(type: CustomSlotType): string {
  if (type === "angka") return "Angka";
  if (type === "bebas") return "Bebas";
  return "Teks";
}

export function extractCustomSlots(code: string): ParsedCustomSlot[] {
  if (!code) return [];
  const results: ParsedCustomSlot[] = [];
  const regex = new RegExp(CUSTOM_SLOT_REGEX.source, "gi");
  let match: RegExpExecArray | null;

  while ((match = regex.exec(code)) !== null) {
    const type = match[1].toLowerCase() as CustomSlotType;
    const label = match[2].trim();
    results.push({
      raw: match[0],
      type,
      label,
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  return results;
}

export function hasCustomSlots(code: string): boolean {
  if (!code) return false;
  return new RegExp(CUSTOM_SLOT_REGEX.source, "i").test(code);
}

export function hasUnfilledCustomSlots(writtenCode: string): boolean {
  if (!writtenCode) return false;
  if (new RegExp(CUSTOM_SLOT_REGEX.source, "i").test(writtenCode)) {
    return true;
  }
  return UNFILLED_BRACKET_SLOT_REGEX.test(writtenCode);
}

// ganti slot kustom dengan nilai contohnya sementara untuk uji eksekusi admin
export function resolveSlotExamplesForExecution(code: string): string {
  if (!code) return code;
  return code.replace(CUSTOM_SLOT_REGEX, (_full, _type: string, label: string) => {
    return label.trim();
  });
}

// ubah penanda slot pada kode patokan menjadi chip warna sebelum proses highlight
export function highlightCodeWithSlotChips(
  rawCode: string,
  highlightFn: (codeText: string) => string
): string {
  if (!rawCode) return "";
  const chips: Array<{ token: string; html: string }> = [];

  const prepared = rawCode.replace(
    CUSTOM_SLOT_REGEX,
    (_full, rawType: string, rawLabel: string) => {
      const slotType = rawType.toLowerCase() as CustomSlotType;
      const typeLabel = formatSlotTypeTitle(slotType);
      const cleanLabel = escapeHtmlBasic(rawLabel.trim());

      const colorClass =
        slotType === "angka"
          ? "bg-sky-500/20 text-sky-300 border-sky-400/40"
          : slotType === "bebas"
          ? "bg-amber-500/20 text-amber-300 border-amber-400/40"
          : "bg-emerald-500/20 text-emerald-300 border-emerald-400/40";

      const idx = chips.length;
      const letters = `${String.fromCharCode(65 + Math.floor(idx / 26))}${String.fromCharCode(
        65 + (idx % 26)
      )}`;
      const token = `ZZZSKILLORASLOT${letters}ZZZ`;
      chips.push({
        token,
        html: `<span class="inline-block px-1.5 py-0.5 mx-0.5 rounded border text-[11px] font-semibold ${colorClass}">[${typeLabel}: ${cleanLabel}]</span>`,
      });
      return token;
    }
  );

  let rendered = highlightFn(prepared);
  for (const item of chips) {
    rendered = rendered.replace(item.token, item.html);
  }
  return rendered;
}
