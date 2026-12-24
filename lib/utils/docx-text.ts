/**
 * Word (.docx) text
 *
 * The text of a Word document: one line per paragraph of its body, in
 * order, with tabs and line breaks kept. A .docx is a ZIP archive whose body
 * is `word/document.xml`; this reads the archive's central directory and
 * inflates that one entry, with no dependency beyond node:zlib. Server only.
 */

import { inflateRawSync } from "node:zlib";

export const NOT_A_DOCX_MESSAGE = "Il file non è un documento Word (.docx) leggibile";

/** Largest body once inflated: a few hundred KB can otherwise become hundreds of MB */
const MAX_BODY_BYTES = 10 * 1024 * 1024;

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_HEADER = 0x04034b50;

/** The bytes of one archive entry; throws when the archive is broken or does not hold it */
function zipEntry(bytes: Uint8Array, name: string): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  // With no such record this reads before the start, which throws
  while (view.getUint32(end, true) !== END_OF_DIRECTORY) end--;

  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== DIRECTORY_ENTRY) throw new Error(NOT_A_DOCX_MESSAGE);
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const skip = nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    if (decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength)) === name) {
      if (view.getUint32(local, true) !== LOCAL_HEADER) throw new Error(NOT_A_DOCX_MESSAGE);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.subarray(start, start + size);
      if (method === 0) return data;
      if (method === 8) return inflateRawSync(data, { maxOutputLength: MAX_BODY_BYTES });
      throw new Error(NOT_A_DOCX_MESSAGE);
    }
    at += 46 + skip;
  }
  throw new Error(NOT_A_DOCX_MESSAGE);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const unescape = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) =>
    code[0] === "#"
      ? String.fromCodePoint(code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : Number(code.slice(1)))
      : (ENTITIES[code] ?? whole),
  );

/** One paragraph's text: its runs' text, tabs and breaks, in order */
const paragraphText = (xml: string) =>
  [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>|<w:cr\s*\/>/g)]
    .map(([tag, text]) => (text !== undefined ? unescape(text) : tag.startsWith("<w:tab") ? "\t" : "\n"))
    .join("");

/** The text of a .docx: its body's paragraphs, one per line; anything else, or a broken archive, is refused */
export function docxText(bytes: Uint8Array): string {
  let body: Uint8Array;
  try {
    body = zipEntry(bytes, "word/document.xml");
  } catch {
    throw new Error(NOT_A_DOCX_MESSAGE);
  }
  const xml = new TextDecoder().decode(body);
  return [...xml.matchAll(/<w:p(?:\s[^>]*?)?\/>|<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)]
    .map(([, inner]) => paragraphText(inner ?? ""))
    .join("\n");
}
