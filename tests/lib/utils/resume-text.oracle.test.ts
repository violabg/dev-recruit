/**
 * This oracle owns what the AI can read of a candidate's CV: which CV links
 * it can use, and the text of a Word (.docx) CV. It owns `resumeSupport` of
 * lib/utils/file-validation.ts and lib/utils/docx-text.ts.
 *
 * ```ts
 * resumeSupport(null)                        // → not usable: "Manca il CV: …"
 * resumeSupport("https://cdn/x/CV.DOCX?v=2") // → usable, Word
 * resumeSupport("https://cdn/x/cv.doc")      // → not usable: the format reason
 * docxText(bytesOf("Mario Rossi", "Java & SQL\tsenior")) // → "Mario Rossi\nJava & SQL\tsenior"
 * docxText(randomBytes)                      // → refused: "Il file non è un documento Word (.docx) leggibile"
 * docxText(bomb)                             // → refused the same way, when the text inflates to more than 10 MB
 * ```
 *
 * The laws, from decision 4 by Paolo Bernardini (GitHub violabg),
 * 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md): "Add Word (.docx)
 * support. Disable 'Genera dal CV' when the CV is missing or unusable and
 * say why. Manual entry always available. No OCR." Formats: for every CV
 * link, no link is not usable (the reason says there is no CV); a link whose
 * file is a PDF or a .docx, whatever the letter case and any query or
 * fragment, is usable with that kind; any other file (.doc included) is not
 * usable, with the format reason. Word text: for every .docx, the text is
 * the body's paragraphs in order, one per line, each the text of its runs
 * with tabs and line breaks kept and the characters XML escapes decoded,
 * whatever the compression of the archive's entries, their order, their
 * extra fields and comments, and the paragraph properties; a file that is not a .docx is refused. Decision by
 * Paolo Bernardini (GitHub violabg), 2026-12-24: a .docx whose body inflates
 * to more than 10 MB is refused too, since a file of a few hundred KB from
 * the public form could otherwise fill the server's memory.
 *
 * How the oracle knows. The histories build the document from a list of
 * paragraphs (the model is that list joined), writing it as Word does:
 * text split into runs at arbitrary points, `xml:space`, tab stops in the
 * paragraph properties, empty paragraphs written `<w:p/>`, other parts of
 * the package around it, entries stored or deflated.
 *
 * Limits: the text of tables, headers, footers, footnotes and text boxes is
 * not promised; a PDF's text is read by the unpdf library, not judged here.
 */
import { oracleProperty, differs, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { crc32, deflateRawSync } from "node:zlib";
import { describe } from "vitest";
import { NOT_A_DOCX_MESSAGE, docxText } from "@/lib/utils/docx-text";
import { CV_FORMAT_REASON, CV_MISSING_REASON, resumeSupport } from "@/lib/utils/file-validation";

const AUTHORITY =
  "Decision 4 by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: \"Add Word (.docx) support. Disable 'Genera dal CV' when the CV is missing or unusable and say why. Manual entry always available. No OCR.\"";

// ---------------------------------------------------------------- formats

const EXTENSIONS = ["pdf", "PDF", "docx", "Docx", "doc", "DOC", "txt", "odt", "pdf.zip", ""] as const;
type Link = { present: boolean; extension: number; suffix: number; host: number };
const SUFFIXES = ["", "?v=2", "#page=1", "?name=cv.doc"] as const;
const HOSTS = ["https://cdn.example.com/resumes/abc", "https://files.example.it/cv.v2/Mario.Rossi"] as const;

const linkOf = (link: Link): string | null =>
  link.present ? `${HOSTS[link.host]}${EXTENSIONS[link.extension] ? `.${EXTENSIONS[link.extension]}` : ""}${SUFFIXES[link.suffix]}` : null;

function supportModel(link: Link) {
  if (!link.present) return { usable: false, reason: CV_MISSING_REASON };
  const extension = EXTENSIONS[link.extension]!.toLowerCase();
  return extension === "pdf" || extension === "docx" ? { usable: true, kind: extension } : { usable: false, reason: CV_FORMAT_REASON };
}

const linkArbitrary = fc.record({
  present: fc.boolean(),
  extension: fc.integer({ min: 0, max: EXTENSIONS.length - 1 }),
  suffix: fc.integer({ min: 0, max: SUFFIXES.length - 1 }),
  host: fc.integer({ min: 0, max: HOSTS.length - 1 }),
});
type Links = { links: Link[] };
const at = (extension: string, rest: Partial<Link> = {}): Link => ({ present: true, extension: EXTENSIONS.indexOf(extension as never), suffix: 0, host: 1, ...rest });

const formatHistories = {
  arbitrary: fc.record({ links: fc.array(linkArbitrary, { minLength: 1, maxLength: 6 }) }),
  states: ["no CV", "PDF", "Word .docx", "Word .doc", "other format", "upper-case extension", "query or fragment after the name", "dots in the path"],
  runs: 60,
  fixedSeeds: [20261213],
  constructed: [
    {
      name: "every kind of link",
      enters: ["no CV", "PDF", "Word .docx", "Word .doc", "other format", "upper-case extension", "query or fragment after the name", "dots in the path"],
      build: (): Links => ({ links: [{ present: false, extension: 0, suffix: 0, host: 0 }, at("PDF", { suffix: 1 }), at("Docx", { suffix: 3 }), at("doc", { suffix: 2 }), at("odt"), at("")] }),
    },
  ],
};

// ---------------------------------------------------------------- Word documents

type Piece = { kind: "text"; chars: string[] } | { kind: "tab" } | { kind: "br" };
type Paragraph = { pieces: Piece[]; tabStops: boolean; empty: "self-closing" | "open" };
type Doc = { paragraphs: Paragraph[]; deflate: boolean[]; partsBefore: number; numericEscapes: boolean; preserve: boolean; comment: boolean; damage: Damage; size: Size; extras: boolean };
type Docs = { docs: Doc[]; garbage: number[][] };

/** The characters of the texts: the constructed documents' own, accents, XML's specials, an emoji */
const CHARS = [...new Set([..."Mario Rossi Java & <SQL> senior dal 2019 Prezzo 5€ 'tasse'", "è", "à", '"', "🙂", "-", ".", "Z"])];
const text = (value: string): Piece => ({ kind: "text", chars: [...value] });
const joined = (piece: Piece) => (piece.kind === "text" ? piece.chars.join("") : "");
const pieceArbitrary: fc.Arbitrary<Piece> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ kind: fc.constant("text" as const), chars: fc.array(fc.constantFrom(...CHARS), { minLength: 1, maxLength: 20 }) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant("tab" as const) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant("br" as const) }) },
);
/**
 * How an archive is broken: its end record, the first directory entry, the
 * body's local header or compression method, an entry count that stops
 * before the body, a directory offset past the end; "none" leaves it whole
 */
const DAMAGES = ["none", "end", "directory", "local", "method", "count", "offset"] as const;
type Damage = (typeof DAMAGES)[number];
/** The body as written, or filled with blanks up to the largest accepted, or one byte over it */
const SIZES = ["as written", "largest", "too large"] as const;
type Size = (typeof SIZES)[number];
const LARGEST_BODY = 10_485_760;
const docArbitrary = fc.record({
  paragraphs: fc.array(
    fc.record({ pieces: fc.array(pieceArbitrary, { maxLength: 5 }), tabStops: fc.boolean(), empty: fc.constantFrom("self-closing" as const, "open" as const) }),
    { minLength: 1, maxLength: 6 },
  ),
  deflate: fc.array(fc.boolean(), { minLength: 3, maxLength: 3 }),
  partsBefore: fc.integer({ min: 0, max: 2 }),
  numericEscapes: fc.boolean(),
  preserve: fc.boolean(),
  comment: fc.boolean(),
  damage: fc.constantFrom(...DAMAGES),
  // A body of 10 MB takes a while to write: rare here, always in a constructed history
  size: fc.constantFrom<Size>(...Array<Size>(98).fill("as written"), "largest", "too large"),
  extras: fc.boolean(),
});

const textOf = (doc: Doc) =>
  doc.paragraphs.map((p) => p.pieces.map((piece) => (piece.kind === "text" ? joined(piece) : piece.kind === "tab" ? "\t" : "\n")).join("")).join("\n");

const escape = (text: string, numeric: boolean) =>
  [...text]
    .map((ch) => {
      if (ch === "&") return numeric ? "&#38;" : "&amp;";
      if (ch === "<") return numeric ? "&#x3C;" : "&lt;";
      if (ch === ">") return "&gt;";
      if (ch === '"') return "&quot;";
      if (ch === "'") return numeric ? "&#39;" : "&apos;";
      if (ch === "€" && numeric) return "&#8364;";
      return ch;
    })
    .join("");

/** The body Word writes: runs split at every piece, properties before the runs */
function documentXml(doc: Doc): string {
  const paragraph = (p: Paragraph) => {
    const props = p.tabStops ? '<w:pPr><w:tabs><w:tab w:val="left" w:pos="720"/></w:tabs></w:pPr>' : "";
    if (p.pieces.length === 0 && p.empty === "self-closing" && !props) return "<w:p/>";
    const runs = p.pieces
      .map((piece) =>
        piece.kind === "text"
          ? `<w:r><w:rPr><w:b/></w:rPr><w:t${doc.preserve ? ' xml:space="preserve"' : ""}>${escape(joined(piece), doc.numericEscapes)}</w:t></w:r>`
          : piece.kind === "tab"
            ? "<w:r><w:tab/></w:r>"
            : "<w:r><w:br/></w:r>",
      )
      .join("");
    return `<w:p w:rsidR="00AB12CD">${props}${runs}</w:p>`;
  };
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${doc.paragraphs.map(paragraph).join("")}<w:sectPr/></w:body></w:document>`;
}

/** A ZIP archive with the given entries, each stored or deflated, optionally with a comment, with the entries' `extras`, and broken as `damage` says (`target`: the entry it breaks) */
function zip(
  entries: Array<{ name: string; data: Uint8Array; deflate: boolean }>,
  { comment = "", damage = "none", target = 0, extras = false }: { comment?: string; damage?: Damage; target?: number; extras?: boolean } = {},
): Uint8Array {
  // What other programs than Word add to an entry, of a different length in each place
  const [localExtra, centralExtra, entryNote] = [28, 9, 5].map((length) => Buffer.alloc(extras ? length : 0, "x")) as [Buffer, Buffer, Buffer];
  const localAt: number[] = [];
  const centralAt: number[] = [];
  let centralOffset = 0;
  const locals: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name);
    const body = entry.deflate ? deflateRawSync(entry.data) : Buffer.from(entry.data);
    const crc = crc32(entry.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(entry.deflate ? 8 : 0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(localExtra.length, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(entry.deflate ? 8 : 0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(centralExtra.length, 30);
    central.writeUInt16LE(entryNote.length, 32);
    central.writeUInt32LE(offset, 42);
    localAt.push(offset);
    centralAt.push(centralOffset);
    centralOffset += central.length + name.length + centralExtra.length + entryNote.length;
    locals.push(local, name, localExtra, body);
    directory.push(central, name, centralExtra, entryNote);
    offset += local.length + name.length + localExtra.length + body.length;
  }
  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const note = Buffer.from(comment);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(damage === "count" ? target : entries.length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(damage === "offset" ? offset + size + 1000 : offset, 16);
  end.writeUInt16LE(note.length, 20);
  const out = Buffer.concat([...locals, ...directory, end, note]);
  if (damage === "end") out.writeUInt32LE(0, offset + size);
  if (damage === "directory") out.writeUInt32LE(0, offset);
  if (damage === "local") out.writeUInt32LE(0, localAt[target]!);
  // 12 is bzip2, a method no .docx uses
  if (damage === "method") out.writeUInt16LE(12, offset + centralAt[target]! + 10);
  return new Uint8Array(out);
}

const utf8 = (text: string) => new TextEncoder().encode(text);
const OTHER_PARTS = [
  { name: "[Content_Types].xml", data: utf8('<?xml version="1.0"?><Types/>') },
  { name: "word/styles.xml", data: utf8('<?xml version="1.0"?><w:styles><w:p><w:r><w:t>Stile</w:t></w:r></w:p></w:styles>') },
];

/** Blanks after the document are no text: they only make the body larger */
function sized(body: Uint8Array, size: Size): Uint8Array {
  if (size === "as written") return body;
  const out = new Uint8Array(LARGEST_BODY + (size === "too large" ? 1 : 0)).fill(0x20);
  out.set(body);
  return out;
}

function docxOf(doc: Doc): Uint8Array {
  const body = { name: "word/document.xml", data: sized(utf8(documentXml(doc)), doc.size) };
  const parts = [...OTHER_PARTS.slice(0, doc.partsBefore), body, ...OTHER_PARTS.slice(doc.partsBefore)];
  return zip(
    parts.map((part, i) => ({ ...part, deflate: doc.deflate[i]! })),
    { comment: doc.comment ? "Creato con Word" : "", damage: doc.damage, target: doc.partsBefore, extras: doc.extras },
  );
}

const docxHistories = {
  arbitrary: fc.record({ docs: fc.array(docArbitrary, { minLength: 1, maxLength: 3 }), garbage: fc.array(fc.array(fc.nat(255), { maxLength: 40 }), { maxLength: 2 }) }),
  states: ["deflated body", "stored body", "body after other parts", "tab kept", "line break kept", "escaped characters decoded", "numeric escapes decoded", "empty paragraph", "tab stops ignored", "not a Word file refused", "archive without a body refused", "archive with a comment", "long file that is not a Word file refused", "entries with extra fields and comments", "largest body read", "inflated body too large refused", ...DAMAGES.filter((d) => d !== "none").map((d) => `refused: broken ${d}`)],
  runs: 60,
  fixedSeeds: [20261213],
  constructed: [
    {
      name: "a CV as Word writes it",
      enters: ["deflated body", "body after other parts", "tab kept", "line break kept", "escaped characters decoded", "empty paragraph", "tab stops ignored", "archive with a comment"],
      build: (): Docs => ({
        docs: [
          {
            paragraphs: [
              { pieces: [text("Mario "), text("Rossi")], tabStops: true, empty: "open" },
              { pieces: [], tabStops: false, empty: "self-closing" },
              { pieces: [text("Java & <SQL>"), { kind: "tab" }, text("senior"), { kind: "br" }, text("dal 2019")], tabStops: false, empty: "open" },
            ],
            deflate: [true, true, true],
            partsBefore: 1,
            numericEscapes: false,
            preserve: true,
            comment: true,
            damage: "none",
            size: "as written",
            extras: false,
          },
        ],
        garbage: [],
      }),
    },
    {
      name: "stored entries, numeric escapes, not a Word file",
      enters: ["stored body", "numeric escapes decoded", "escaped characters decoded", "not a Word file refused", "archive without a body refused"],
      build: (): Docs => ({
        docs: [{ paragraphs: [{ pieces: [text("Prezzo 5€ & 'tasse'")], tabStops: false, empty: "open" }], deflate: [false, false, false], partsBefore: 0, numericEscapes: true, preserve: false, comment: false, damage: "none", size: "as written", extras: false }],
        garbage: [[37, 80, 68, 70, 45], []],
      }),
    },
    {
      name: "broken archives",
      enters: ["refused: broken end", "refused: broken directory", "refused: broken local", "long file that is not a Word file refused"],
      build: (): Docs => ({
        docs: [broken("end", 1), broken("directory", 0), broken("local", 2)],
        // As long as an archive's end record, with no such record
        garbage: [Array.from({ length: 30 }, (_, i) => (i * 37) % 256)],
      }),
    },
    {
      name: "archives broken inside the directory",
      enters: ["refused: broken method", "refused: broken count", "refused: broken offset"],
      build: (): Docs => ({ docs: [broken("method", 1), broken("count", 2), broken("offset", 0)], garbage: [] }),
    },
    {
      name: "archives of other programs",
      enters: ["entries with extra fields and comments", "body after other parts", "stored body", "deflated body"],
      build: (): Docs => ({ docs: [{ ...broken("none", 2), extras: true }, { ...broken("none", 1), extras: true }], garbage: [] }),
    },
    {
      name: "bodies at the size limit",
      enters: ["largest body read", "inflated body too large refused"],
      build: (): Docs => ({ docs: [{ ...broken("none", 1), deflate: [false, true, false], size: "largest" }, { ...broken("none", 0), size: "too large" }], garbage: [] }),
    },
  ],
};

/** A one-paragraph document, its body after `partsBefore` other parts, broken as `damage` says */
function broken(damage: Damage, partsBefore: number): Doc {
  return { paragraphs: [{ pieces: [text("Mario Rossi")], tabStops: false, empty: "open" }], deflate: [true, false, true], partsBefore, numericEscapes: false, preserve: false, comment: false, damage, size: "as written", extras: false };
}

/** Only a deflated body grows: a stored one is as large as the file sent */
const isBomb = (doc: Doc) => doc.size === "too large" && doc.deflate[doc.partsBefore]!;

type DocsExpected = { outcomes: Array<{ text: string } | { error: string }>; garbage: string[]; states: string[] };

function docxModel(docs: Docs): DocsExpected {
  const states = new Set<string>();
  for (const doc of docs.docs) {
    const bodyIndex = doc.partsBefore;
    states.add(doc.deflate[bodyIndex] ? "deflated body" : "stored body");
    if (bodyIndex > 0) states.add("body after other parts");
    const pieces = doc.paragraphs.flatMap((p) => p.pieces);
    if (pieces.some((p) => p.kind === "tab")) states.add("tab kept");
    if (pieces.some((p) => p.kind === "br")) states.add("line break kept");
    if (pieces.some((p) => p.kind === "text" && /[&<>"']/.test(joined(p)))) states.add(doc.numericEscapes ? "numeric escapes decoded" : "escaped characters decoded");
    if (doc.numericEscapes && pieces.some((p) => p.kind === "text" && /[&<>"']/.test(joined(p)))) states.add("escaped characters decoded");
    if (doc.paragraphs.some((p) => p.pieces.length === 0)) states.add("empty paragraph");
    if (doc.paragraphs.some((p) => p.tabStops)) states.add("tab stops ignored");
    if (doc.comment) states.add("archive with a comment");
    if (doc.extras && doc.damage === "none") states.add("entries with extra fields and comments");
    if (doc.damage !== "none") states.add(`refused: broken ${doc.damage}`);
    else if (isBomb(doc)) states.add("inflated body too large refused");
    else if (doc.size === "largest") states.add("largest body read");
  }
  if (docs.garbage.length) states.add("not a Word file refused");
  states.add("archive without a body refused");
  if (docs.garbage.some((bytes) => bytes.length >= 22)) states.add("long file that is not a Word file refused");
  return {
    outcomes: docs.docs.map((doc) => (doc.damage === "none" && !isBomb(doc) ? { text: textOf(doc) } : { error: NOT_A_DOCX_MESSAGE })),
    garbage: docs.garbage.map(() => NOT_A_DOCX_MESSAGE),
    states: [...states],
  };
}

const attempt = (bytes: Uint8Array) => {
  try {
    return { text: docxText(bytes) };
  } catch (error) {
    return { error: (error as Error).message };
  }
};

async function docxDriver(docs: Docs, observe: (checkpoint: string, value: unknown) => void) {
  docs.docs.forEach((doc, i) => observe(`doc ${i}`, attempt(docxOf(doc))));
  docs.garbage.forEach((bytes, i) => observe(`garbage ${i}`, attempt(new Uint8Array(bytes))));
  observe("no body", attempt(zip(OTHER_PARTS.map((part) => ({ ...part, deflate: true })))));
}

const LAW_TEXT = "Word text";
function checkText(_docs: Docs, trace: ReadonlyArray<Observation>, expected: DocsExpected): Verdict {
  for (const o of trace) {
    const [kind, index] = o.checkpoint.split(" ");
    const owed =
      kind === "doc" ? expected.outcomes[Number(index)] : kind === "garbage" ? { error: expected.garbage[Number(index)] } : { error: NOT_A_DOCX_MESSAGE };
    const verdict = differs(o.checkpoint, LAW_TEXT, o.value, owed);
    if (verdict) return verdict;
  }
  return pass;
}

// ---------------------------------------------------------------- formats: model and checks

type LinksExpected = { support: unknown[]; states: string[] };
function linksModel(plan: Links): LinksExpected {
  const states = new Set<string>();
  for (const link of plan.links) {
    if (!link.present) {
      states.add("no CV");
      continue;
    }
    const extension = EXTENSIONS[link.extension]!;
    const lower = extension.toLowerCase();
    states.add(lower === "pdf" ? "PDF" : lower === "docx" ? "Word .docx" : lower === "doc" ? "Word .doc" : "other format");
    if (extension !== lower) states.add("upper-case extension");
    if (SUFFIXES[link.suffix]) states.add("query or fragment after the name");
    if (link.host === 1) states.add("dots in the path");
  }
  return { support: plan.links.map(supportModel), states: [...states] };
}

async function linksDriver(plan: Links, observe: (checkpoint: string, value: unknown) => void) {
  plan.links.forEach((link, i) => {
    try {
      observe(`link ${i}`, resumeSupport(linkOf(link)));
    } catch (error) {
      observe(`link ${i}`, { threw: String(error) });
    }
  });
}

const LAW_FORMATS = "formats";
function checkFormats(_plan: Links, trace: ReadonlyArray<Observation>, expected: LinksExpected): Verdict {
  for (const o of trace) {
    const verdict = differs(o.checkpoint, LAW_FORMATS, o.value, expected.support[Number(o.checkpoint.slice(5))]);
    if (verdict) return verdict;
  }
  return pass;
}

describe("what the AI can read of a CV", () => {
  oracleProperty({
    owns: ["lib/utils/file-validation.ts#resumeSupport"],
    id: "resume-text/formats",
    histories: formatHistories,
    resolve: (plan: Links) => plan,
    model: linksModel,
    reached: (_plan: Links, _trace: ReadonlyArray<Observation>, expected: LinksExpected) => expected.states,
    driver: linksDriver,
    law: {
      statement:
        "For every CV link: no link is not usable, with the no-CV reason; a PDF or .docx file, whatever the letter case and any query or fragment, is usable with that kind; any other file, .doc included, is not usable, with the format reason.",
      authority: AUTHORITY,
      limits: "A usable file may still hold no text (a scanned PDF): that is found when the text is read.",
    },
    check: checkFormats,
    calibrations: [
      {
        name: "a .doc called usable",
        law: LAW_FORMATS,
        history: { constructed: "every kind of link" },
        corrupt: (trace) => trace.map((o) => (o.checkpoint === "link 3" ? { ...o, value: { usable: true, kind: "docx" } } : o)),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/utils/docx-text.ts"],
    id: "resume-text/docx",
    histories: docxHistories,
    resolve: (docs: Docs) => docs,
    model: docxModel,
    reached: (_docs: Docs, _trace: ReadonlyArray<Observation>, expected: DocsExpected) => expected.states,
    driver: docxDriver,
    law: {
      statement:
        "For every .docx, the text is its body's paragraphs in order, one per line, each the text of its runs with tabs and line breaks kept and escaped characters decoded, whatever the entries' compression, order, extra fields and comments, an archive comment and the paragraph properties; a file that is not a .docx, or a broken archive (end record, directory entry, local header, compression method, entry count or directory offset), or one whose body inflates to more than 10 MB, is refused with the message that it is not a readable Word document.",
      authority: `${AUTHORITY}; decision by Paolo Bernardini (GitHub violabg), 2026-12-24: a Word file whose body inflates to more than 10 MB is refused`,
      limits: "Tables, headers, footers, footnotes and text boxes are not promised.",
    },
    check: checkText,
    calibrations: [
      {
        name: "runs glued without the tab",
        law: LAW_TEXT,
        history: { constructed: "a CV as Word writes it" },
        corrupt: (trace) => trace.map((o) => (o.checkpoint === "doc 0" ? { ...o, value: { text: "Mario Rossi\n\nJava & <SQL>senior\ndal 2019" } } : o)),
      },
      {
        name: "escapes left as written",
        law: LAW_TEXT,
        history: { constructed: "stored entries, numeric escapes, not a Word file" },
        corrupt: (trace) => trace.map((o) => (o.checkpoint === "doc 0" ? { ...o, value: { text: "Prezzo 5&#8364; &#38; &#39;tasse&#39;" } } : o)),
      },
      {
        name: "a body over the limit read anyway",
        law: LAW_TEXT,
        history: { constructed: "bodies at the size limit" },
        corrupt: (trace) => trace.map((o) => (o.checkpoint === "doc 1" ? { ...o, value: { text: "Mario Rossi" } } : o)),
      },
    ],
  });
});
