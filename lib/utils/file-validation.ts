/**
 * Largest file a form sends. Vercel refuses a request over 4.5 MB before it
 * reaches the app, so nothing could explain the refusal: the difference is
 * room for the form's other fields.
 */
export const MAX_UPLOAD_MB = 4;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

const TOO_LARGE_MESSAGE = `Il file è troppo grande. Dimensione massima: ${MAX_UPLOAD_MB} MB`;

const CODEBASE_ALLOWED_TYPES = [
  "application/zip",
  "application/x-zip-compressed",
  "multipart/x-zip",
  "application/octet-stream",
  "",
];

/**
 * Check ZIP magic bytes (local file header, empty archive, or spanned archive).
 */
export function hasZipMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return false;
  const third = bytes[2];
  const fourth = bytes[3];
  return (
    (third === 0x03 && fourth === 0x04) ||
    (third === 0x05 && fourth === 0x06) ||
    (third === 0x07 && fourth === 0x08)
  );
}

/**
 * Validate that a file is an acceptable ZIP codebase archive (client-safe).
 */
export function validateCodebaseArchiveFile(file: File): {
  valid: boolean;
  error?: string;
} {
  if (file.size === 0) {
    return {
      valid: false,
      error: "L'archivio ZIP è vuoto",
    };
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return { valid: false, error: TOO_LARGE_MESSAGE };
  }

  const ext = "." + (file.name.split(".").pop()?.toLowerCase() || "");
  if (ext !== ".zip") {
    return {
      valid: false,
      error: "Formato file non supportato. Carica un archivio ZIP (.zip)",
    };
  }

  if (!CODEBASE_ALLOWED_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: "Formato file non supportato. Carica un archivio ZIP (.zip)",
    };
  }

  return { valid: true };
}

/**
 * The accepted CV formats, by extension: the type a stored file is served
 * with, and how its content begins (`start`: its first bytes, one character
 * each). A browser's own type is never trusted: it is part of the request.
 */
const RESUME_FORMATS = {
  pdf: {
    contentType: "application/pdf",
    // Readers accept a few bytes before the header
    begins: (start: string) => start.includes("%PDF-"),
  },
  doc: {
    contentType: "application/msword",
    // Word also saves and opens RTF under this extension
    begins: (start: string) =>
      start.startsWith("\xd0\xcf\x11\xe0") || start.startsWith("{\\rtf"),
  },
  docx: {
    contentType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    begins: (start: string) => start.startsWith("PK\x03\x04"),
  },
} as const;

const RESUME_START_BYTES = 1024;

const isResumeExtension = (
  extension: string,
): extension is keyof typeof RESUME_FORMATS =>
  Object.hasOwn(RESUME_FORMATS, extension);

/** The CV format a file name declares, null when it is not an accepted one */
export function resumeFormat(filename: string) {
  const extension = filename.split(".").pop()?.toLowerCase() ?? "";
  return isResumeExtension(extension)
    ? { extension, ...RESUME_FORMATS[extension] }
    : null;
}

type FileCheck = { valid: boolean; error?: string };

/** What a form can tell of a CV before sending it: its size and its name */
export function validateResumeFile(file: File): FileCheck {
  if (file.size > MAX_UPLOAD_BYTES) {
    return { valid: false, error: TOO_LARGE_MESSAGE };
  }
  if (!resumeFormat(file.name)) {
    return {
      valid: false,
      error: "Formato file non supportato. Usa PDF, DOC o DOCX",
    };
  }
  return { valid: true };
}

/** The server's check of a CV: also that its content is of the format its name declares */
export async function checkResumeFile(file: File): Promise<FileCheck> {
  const check = validateResumeFile(file);
  if (!check.valid) return check;

  const bytes = await file.slice(0, RESUME_START_BYTES).arrayBuffer();
  const start = String.fromCharCode(...new Uint8Array(bytes));
  return resumeFormat(file.name)?.begins(start)
    ? check
    : {
        valid: false,
        error:
          "Il contenuto del file non corrisponde al formato: esporta di nuovo il CV in PDF o Word",
      };
}

export const CV_AI_HINT =
  "Per la sintesi AI e le domande personalizzate serve un PDF con testo selezionabile o un file Word .docx. I file .doc si consultano manualmente.";

export const CV_MISSING_REASON =
  "Manca il CV: inserisci le domande a mano.";
export const CV_FORMAT_REASON =
  "Il CV non è un PDF né un file Word .docx: aprilo e inserisci le domande a mano.";
export const CV_NO_TEXT_REASON =
  "Il CV non contiene testo leggibile (forse è una scansione): inserisci le domande a mano.";

export type ResumeSupport =
  | { usable: true; kind: "pdf" | "docx" }
  | { usable: false; reason: string };

/** Whether the AI can read the CV at this link, and why not when it cannot */
export function resumeSupport(url: string | null | undefined): ResumeSupport {
  if (!url) return { usable: false, reason: CV_MISSING_REASON };
  const [, extension = ""] = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(url) ?? [];
  const kind = extension.toLowerCase();
  return kind === "pdf" || kind === "docx"
    ? { usable: true, kind }
    : { usable: false, reason: CV_FORMAT_REASON };
}
