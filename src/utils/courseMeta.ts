export interface CourseParsedMeta {
  description: string;
  content: string;
  imageUrl: string | null;
  registrationStart: string | null;
  registrationEnd: string | null;
  eventStart: string | null;
  eventEnd: string | null;
  discountPercent: number;
  level: string | null;
  category: string | null;
  targetLearning: string[] | string | null;
  syllabus: unknown[] | string | null;
  defaultLanguage?: string | null;
}

export interface CourseEncodeParams {
  description?: string;
  content?: string;
  imageUrl?: string | null;
  registrationStart?: string | null;
  registrationEnd?: string | null;
  eventStart?: string | null;
  eventEnd?: string | null;
  discountPercent?: number;
  level?: string | null;
  category?: string | null;
  targetLearning?: string[] | string | null;
  syllabus?: unknown[] | string | null;
  defaultLanguage?: string | null;
}

// ekstrak blok json meta secara aman meskipun isi materi mengandung karakter -->
export function extractCourseMetaBlock(
  rawDesc: string
): { meta: Record<string, unknown>; htmlContent: string } | null {
  if (!rawDesc || !rawDesc.startsWith("<!--meta:")) return null;
  const startIdx = 9; // panjang "<!--meta:"

  // coba dari penutup terakhir terlebih dahulu
  const lastClose = rawDesc.lastIndexOf("-->");
  if (lastClose > startIdx) {
    try {
      const meta = JSON.parse(rawDesc.slice(startIdx, lastClose));
      const htmlContent = rawDesc.slice(lastClose + 3).trim();
      return { meta, htmlContent };
    } catch {
      // lanjutkan pencarian maju jika ada --> di konten html setelah meta
    }
  }

  let searchPos = startIdx;
  while (searchPos < rawDesc.length) {
    const closeIdx = rawDesc.indexOf("-->", searchPos);
    if (closeIdx === -1) break;
    try {
      const meta = JSON.parse(rawDesc.slice(startIdx, closeIdx));
      const htmlContent = rawDesc.slice(closeIdx + 3).trim();
      return { meta, htmlContent };
    } catch {
      searchPos = closeIdx + 3;
    }
  }

  return null;
}

export function parseCourseDescription(rawDesc: string | null | undefined): CourseParsedMeta {
  if (!rawDesc) {
    return {
      description: "",
      content: "",
      imageUrl: null,
      registrationStart: null,
      registrationEnd: null,
      eventStart: null,
      eventEnd: null,
      discountPercent: 0,
      level: null,
      category: null,
      targetLearning: null,
      syllabus: null,
      defaultLanguage: null,
    };
  }

  // periksa format json meta secara aman
  const extracted = extractCourseMetaBlock(rawDesc);
  if (extracted) {
    const { meta: parsedMeta, htmlContent } = extracted;
    return {
      description: (parsedMeta.description as string) || "",
      content: htmlContent || (parsedMeta.content as string) || "",
      imageUrl: (parsedMeta.image_url as string) || null,
      registrationStart: (parsedMeta.registration_start as string) || null,
      registrationEnd: (parsedMeta.registration_end as string) || null,
      eventStart: (parsedMeta.event_start as string) || null,
      eventEnd: (parsedMeta.event_end as string) || null,
      discountPercent: Number(parsedMeta.discount_percent || 0),
      level: (parsedMeta.level as string) || null,
      category: (parsedMeta.category as string) || null,
      targetLearning: (parsedMeta.target_learning as string[] | string) || null,
      syllabus: (parsedMeta.syllabus as unknown[] | string) || null,
      defaultLanguage: (parsedMeta.default_language as string) || null,
    };
  }

  // periksa format legacy image
  const imgMatch = rawDesc.match(/^<!--image:(.*?)-->\s*/);
  if (imgMatch) {
    const imgUrl = imgMatch[1];
    const htmlContent = rawDesc.replace(imgMatch[0], "").trim();
    return {
      description: htmlContent.replace(/<[^>]*>?/gm, "").trim(),
      content: htmlContent,
      imageUrl: imgUrl || null,
      registrationStart: null,
      registrationEnd: null,
      eventStart: null,
      eventEnd: null,
      discountPercent: 0,
      level: null,
      category: null,
      targetLearning: null,
      syllabus: null,
    };
  }

  return {
    description: rawDesc.replace(/<[^>]*>?/gm, "").trim(),
    content: rawDesc,
    imageUrl: null,
    registrationStart: null,
    registrationEnd: null,
    eventStart: null,
    eventEnd: null,
    discountPercent: 0,
    level: null,
    category: null,
    targetLearning: null,
    syllabus: null,
  };
}

export function encodeCourseDescription(params: CourseEncodeParams): string {
  const metaObj: Record<string, unknown> = {};

  if (params.imageUrl && params.imageUrl.trim()) {
    metaObj.image_url = params.imageUrl.trim();
  }
  if (params.description && params.description.trim()) {
    metaObj.description = params.description.trim();
  }
  if (params.registrationStart && params.registrationStart.trim()) {
    metaObj.registration_start = params.registrationStart.trim();
  }
  if (params.registrationEnd && params.registrationEnd.trim()) {
    metaObj.registration_end = params.registrationEnd.trim();
  }
  if (params.eventStart && params.eventStart.trim()) {
    metaObj.event_start = params.eventStart.trim();
  }
  if (params.eventEnd && params.eventEnd.trim()) {
    metaObj.event_end = params.eventEnd.trim();
  }
  if (params.discountPercent !== undefined && params.discountPercent !== null) {
    metaObj.discount_percent = params.discountPercent;
  }
  if (params.level && params.level.trim()) {
    metaObj.level = params.level.trim();
  }
  if (params.category && params.category.trim()) {
    metaObj.category = params.category.trim();
  }
  if (params.targetLearning) {
    metaObj.target_learning = params.targetLearning;
  }
  if (params.syllabus) {
    metaObj.syllabus = params.syllabus;
  }
  if (params.defaultLanguage && params.defaultLanguage.trim() && params.defaultLanguage !== "auto") {
    metaObj.default_language = params.defaultLanguage.trim();
  }

  const content = (params.content || "").trim();

  if (Object.keys(metaObj).length === 0) {
    return content;
  }

  const safeMetaJson = JSON.stringify(metaObj).replace(/-->/g, "--\\u003e");
  return `<!--meta:${safeMetaJson}-->\n${content}`;
}
