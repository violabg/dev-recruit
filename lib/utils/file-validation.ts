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
 * Validate that a file is an acceptable resume format
 */
export function validateResumeFile(file: File): {
  valid: boolean;
  error?: string;
} {
  const ALLOWED_TYPES = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];
  const ALLOWED_EXTENSIONS = [".pdf", ".doc", ".docx"];

  if (file.size > MAX_UPLOAD_BYTES) {
    return { valid: false, error: TOO_LARGE_MESSAGE };
  }

  const fileExtension = "." + (file.name.split(".").pop()?.toLowerCase() || "");
  const isValidType =
    ALLOWED_TYPES.includes(file.type) ||
    ALLOWED_EXTENSIONS.includes(fileExtension);

  if (!isValidType) {
    return {
      valid: false,
      error: "Formato file non supportato. Usa PDF, DOC o DOCX",
    };
  }

  return { valid: true };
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
