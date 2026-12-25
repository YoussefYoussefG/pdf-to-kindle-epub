import JSZip from "jszip";

export type UiLocale = "en" | "ar";

export interface StagedPdfInput {
  id: string;
  file: File;
  sourceZip?: string;
}

export type FileWarningCode =
  | "unsupported_extension"
  | "invalid_pdf_header"
  | "invalid_zip_header"
  | "empty_zip"
  | "zip_contains_non_pdf"
  | "zip_contains_invalid_pdf"
  | "batch_limit_exceeded";

export interface FileValidationWarning {
  id: string;
  code: FileWarningCode;
  fileName: string;
  invalidEntries?: string[];
  message: string;
  pdfFormatNote: string;
  zipFormatNote: string;
}

export interface FileValidationResult {
  acceptedFiles: StagedPdfInput[];
  warnings: FileValidationWarning[];
}

function getFormatNotes(locale: UiLocale): {
  pdfFormatNote: string;
  zipFormatNote: string;
} {
  if (locale === "ar") {
    return {
      pdfFormatNote:
        "تنسيق PDF المطلوب: ملف بامتداد ‎.pdf‎ صالح ويبدأ بترويسة PDF الحقيقية (‎%PDF-‎)، غير مشفّر وبنص قابل للتحديد (يدعم العربية والإنجليزية).",
      zipFormatNote:
        "تنسيق الملف المضغوط المطلوب: أرشيف ‎.zip‎ قياسي يحتوي فقط على ملفات ‎.pdf‎ صالحة. يتم رفض ملف ‎.zip‎ بالكامل إذا احتوى على أي امتداد آخر (مثل ‎.txt‎ أو ‎.docx‎ أو الصور أو ‎.rar‎).",
    };
  }

  return {
    pdfFormatNote:
      "Required PDF format: a valid .pdf file with a real %PDF- header (unencrypted, with selectable Unicode text — supports Arabic & English).",
    zipFormatNote:
      "Required ZIP format: a standard .zip archive containing ONLY valid .pdf files. The entire .zip archive is refused if it contains any other extension (e.g., .txt, .docx, images, .epub, .rar).",
  };
}

function getExtension(name: string): string {
  const base = name.split("/").pop() || name;
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === base.length - 1) return "(no extension)";
  return base.slice(dotIdx).toLowerCase();
}

function isOsMetadataEntry(entryPath: string): boolean {
  const normalized = entryPath.replace(/\\/g, "/");
  if (normalized.startsWith("__MACOSX/") || normalized.includes("/__MACOSX/")) {
    return true;
  }
  const base = (normalized.split("/").pop() || "").toLowerCase();
  return base === ".ds_store" || base === "thumbs.db" || base === "desktop.ini";
}

function generateInputId(prefix = "pdf"): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Checks whether the byte slice starts with a real PDF magic header (%PDF-)
 * within the first 1024 bytes (per PDF spec).
 */
export function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  const maxOffset = Math.min(bytes.length - 5, 1024);
  if (maxOffset < 0) return false;
  for (let i = 0; i <= maxOffset; i += 1) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Checks for standard ZIP magic bytes (PK\x03\x04, PK\x05\x06, or PK\x07\x08).
 */
export function hasZipMagicHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return false;
  return (
    (bytes[2] === 0x03 && bytes[3] === 0x04) ||
    (bytes[2] === 0x05 && bytes[3] === 0x06) ||
    (bytes[2] === 0x07 && bytes[3] === 0x08)
  );
}

export function createBatchLimitWarning(
  skippedNames: string[],
  maxCount: number,
  locale: UiLocale = "en"
): FileValidationWarning {
  const notes = getFormatNotes(locale);
  const listed = skippedNames.join(locale === "ar" ? "، " : ", ");
  return {
    id: generateInputId("warn"),
    code: "batch_limit_exceeded",
    fileName: skippedNames[0] || "batch",
    invalidEntries: skippedNames,
    message:
      locale === "ar"
        ? `الحد الأقصى للدفعة هو ${maxCount} ملفات PDF في المرة الواحدة. تم تخطي الملفات الإضافية التالية: ${listed}. قم بتنزيل الكتب الحالية أو مسح القائمة لتحويل المزيد.`
        : `You can convert up to ${maxCount} PDFs at a time. The following extra file(s) were skipped: ${listed}. Download or remove existing files to add more.`,
    ...notes,
  };
}

/**
 * Strictly validates dropped/selected files and expands valid .zip folders into
 * PDF File instances. Refuses an entire .zip archive if ANY file inside it has
 * a non-.pdf extension or fails PDF header verification.
 */
export async function validateAndExpandInputs(
  files: File[],
  locale: UiLocale = "en"
): Promise<FileValidationResult> {
  const acceptedFiles: StagedPdfInput[] = [];
  const warnings: FileValidationWarning[] = [];
  const notes = getFormatNotes(locale);

  for (const file of files) {
    const ext = getExtension(file.name);

    if (ext === ".pdf") {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (!hasPdfMagicHeader(bytes)) {
        warnings.push({
          id: generateInputId("warn"),
          code: "invalid_pdf_header",
          fileName: file.name,
          message:
            locale === "ar"
              ? `تم رفض الملف "${file.name}": يحمل الامتداد ‎.pdf‎ لكنه ليس ملف PDF صالحاً (ترويسة ‎%PDF-‎ مفقودة).`
              : `Refused "${file.name}": it has a .pdf extension, but it is not a valid PDF document (missing %PDF- header).`,
          ...notes,
        });
        continue;
      }

      acceptedFiles.push({
        id: generateInputId("pdf"),
        file,
      });
      continue;
    }

    if (ext === ".zip") {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);

      if (!hasZipMagicHeader(bytes)) {
        warnings.push({
          id: generateInputId("warn"),
          code: "invalid_zip_header",
          fileName: file.name,
          message:
            locale === "ar"
              ? `تم رفض الملف المضغوط "${file.name}": الملف تالف أو ليس أرشيف ‎.zip‎ قياسياً.`
              : `Refused "${file.name}": the file is corrupted or not a valid standard .zip archive.`,
          ...notes,
        });
        continue;
      }

      let zip: JSZip;
      try {
        zip = await JSZip.loadAsync(bytes);
      } catch {
        warnings.push({
          id: generateInputId("warn"),
          code: "invalid_zip_header",
          fileName: file.name,
          message:
            locale === "ar"
              ? `تم رفض الملف المضغوط "${file.name}": تعذّرت قراءة محتويات الأرشيف.`
              : `Refused "${file.name}": could not read the contents of the .zip archive.`,
          ...notes,
        });
        continue;
      }

      const entries = Object.values(zip.files).filter(
        (entry) => !entry.dir && !isOsMetadataEntry(entry.name)
      );

      if (entries.length === 0) {
        warnings.push({
          id: generateInputId("warn"),
          code: "empty_zip",
          fileName: file.name,
          message:
            locale === "ar"
              ? `تم رفض الملف المضغوط "${file.name}": الأرشيف فارغ ولا يحتوي على أي ملفات ‎.pdf‎.`
              : `Refused "${file.name}": the .zip archive is empty and contains no .pdf files.`,
          ...notes,
        });
        continue;
      }

      const nonPdfEntries = entries.filter(
        (entry) => !entry.name.toLowerCase().endsWith(".pdf")
      );

      if (nonPdfEntries.length > 0) {
        const listed = nonPdfEntries.map((entry) => {
          const entryExt = getExtension(entry.name);
          return `${entry.name} (${entryExt})`;
        });
        warnings.push({
          id: generateInputId("warn"),
          code: "zip_contains_non_pdf",
          fileName: file.name,
          invalidEntries: listed,
          message:
            locale === "ar"
              ? `تم رفض الملف المضغوط "${file.name}" بالكامل لأنه يحتوي على ملفات غير مدعومة داخل الأرشيف: ${listed.join("، ")}.`
              : `Refused the entire ZIP archive "${file.name}" because it contains unsupported file format(s) inside: ${listed.join(", ")}.`,
          ...notes,
        });
        continue;
      }

      // Verify every PDF inside the ZIP has a real %PDF- magic header before accepting ANY file from it.
      const invalidPdfEntries: string[] = [];
      const extractedPdfs: StagedPdfInput[] = [];

      for (const entry of entries) {
        const entryBuffer = await entry.async("arraybuffer");
        const entryBytes = new Uint8Array(entryBuffer);
        const baseName = entry.name.split("/").pop() || entry.name;
        if (!hasPdfMagicHeader(entryBytes)) {
          invalidPdfEntries.push(entry.name);
          continue;
        }
        const pdfBlob = new Blob([entryBuffer], { type: "application/pdf" });
        const pdfFile = new File([pdfBlob], baseName, {
          type: "application/pdf",
        });
        extractedPdfs.push({
          id: generateInputId("pdf"),
          file: pdfFile,
          sourceZip: file.name,
        });
      }

      if (invalidPdfEntries.length > 0) {
        warnings.push({
          id: generateInputId("warn"),
          code: "zip_contains_invalid_pdf",
          fileName: file.name,
          invalidEntries: invalidPdfEntries,
          message:
            locale === "ar"
              ? `تم رفض الملف المضغوط "${file.name}" بالكامل لأن ملفات PDF التالية داخله غير صالحة (ترويسة ‎%PDF-‎ مفقودة): ${invalidPdfEntries.join("، ")}.`
              : `Refused the entire ZIP archive "${file.name}" because the following entry/entries inside are not valid PDF documents (missing %PDF- header): ${invalidPdfEntries.join(", ")}.`,
          ...notes,
        });
        continue;
      }

      acceptedFiles.push(...extractedPdfs);
      continue;
    }

    warnings.push({
      id: generateInputId("warn"),
      code: "unsupported_extension",
      fileName: file.name,
      message:
        locale === "ar"
          ? `تم رفض الملف "${file.name}" (${ext}): هذا الامتداد غير مدعوم. يُسمح فقط بملفات ‎.pdf‎ أو أرشيف ‎.zip‎ يحتوي حصرياً على ملفات ‎.pdf‎.`
          : `Refused "${file.name}" (${ext}): unsupported file format. Only .pdf files or .zip archives containing exclusively .pdf files are accepted.`,
      ...notes,
    });
  }

  return { acceptedFiles, warnings };
}
