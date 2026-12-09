/**
 * This oracle owns the calendar invite of a session: the `.ics` text that
 * `buildSessionIcs(session, now)` returns for interviewers to import, and the
 * plain summary that `buildSessionSummary(session)` returns for the clipboard
 * and for the invite's description. It owns
 * `lib/utils/session-calendar.ts#buildSessionIcs` and `#buildSessionSummary`.
 *
 * ```ts
 * buildSessionIcs({ title: "Fase; tecnica", meetingUrl: link, ... }, now)
 * // → unfolded and unescaped: SUMMARY "Sessione: Fase; tecnica", DESCRIPTION the summary, LOCATION the link
 * // → no line over 75 octets, and no character split across lines
 * // → one VEVENT: UID sess-1@dev-recruit, DTEND = DTSTART + duration, STATUS CANCELLED only when cancelled
 * buildSessionSummary(session) // → "Sessione: …\nQuando: martedì 17 novembre 2026, 10:30 (durata 60 min)\nLink: …"
 * buildSessionIcs({ ..., meetingUrl: "https://meet.example/a\r\nATTENDEE:mailto:x@evil" }, now)
 * // → still exactly one URL property: URL:https://meet.example/aATTENDEE:mailto:x@evil
 * ```
 *
 * Why does a link need more care than a title? The title goes into a TEXT
 * property, where a line break is escaped as `\n`. `URL` holds a URI, which
 * has no escapes at all: a CR or LF written there raw ends the property, and
 * what follows becomes a property of the event (an `ATTENDEE`, an alarm, a
 * second `VEVENT`). Every form that sets a link accepts one with a line break:
 * `z.url()` does, and the admin correction takes any string.
 *
 * Three parts make the invite: the escape (TEXT values escape `\`, `;`, `,`
 * and line breaks), the fold (a content line longer than 75 octets continues
 * on lines that start with one space), and the link (the meeting URL, written
 * once as the URI a browser opens).
 *
 * The laws. Text round trip: for every title, link and interviewer names,
 * unfolding the file and unescaping SUMMARY, DESCRIPTION and LOCATION gives
 * "Sessione: " + title, the summary, and the link, with each line break (CR,
 * LF, CRLF) as LF and control characters other than TAB dropped (RFC 5545
 * §3.1, §3.3.11). Line length: every physical line ends in CRLF, holds no
 * other CR or LF, is at most 75 octets of UTF-8, continuation lines start
 * with one space, and no fold falls inside a character (RFC 5545 §3.1); a
 * content line of at most 75 octets is never folded, and every piece of a
 * folded one but the last is full: its next character would not fit (decision
 * by Paolo Bernardini, GitHub violabg, 2026-12-09). Event
 * properties: exactly the properties the function's comment lists, in order,
 * with UID `{sessionId}@dev-recruit`, DTSTAMP = now, DTSTART = the session
 * time and DTEND = start + duration as UTC `yyyymmddThhmmssZ` to the second,
 * SEQUENCE, STATUS `CANCELLED` only when cancelled, and LOCATION/URL only
 * when the link parses, URL being the link as a browser parses it. Summary
 * text: the title line (`ANNULLATA — ` first when cancelled), `Quando:
 * <date> (durata N min)` with the date as `martedì 17 novembre 2026, 10:30`
 * in Europe/Rome, `Link: <link>` only with a link, then `Intervistatori:`
 * and one `- name` line each, only with interviewers. No throw: every valid
 * session returns. Easy to get wrong: a CR alone, an astral character at the
 * 75th octet, a lone surrogate, a link that only parses after the browser
 * drops its line breaks, and a session whose time has milliseconds.
 *
 * How the oracle knows. The model computes each expectation from the
 * generated session alone: the TEXT values from the input strings and the
 * two cleaning rules, the times from `getUTC*` parts, the date text from a
 * table of Italian weekday and month names over the Rome calendar parts that
 * `Intl` (the platform's time zone data) gives, and the link from the WHATWG
 * `URL` parser, which is what "the link as a browser parses it" means. The
 * check unfolds and unescapes the real output strictly: a raw `;`, `,` or
 * control character, or an unknown escape, makes a TEXT value invalid.
 *
 * Limits: the oracle reads the strings these functions return, not the bytes
 * a browser's `Blob` writes, so a lone surrogate is judged as the U+FFFD its
 * UTF-8 encoding becomes. Session times run from 2000 to 2099.
 */
import { oracleProperty, differs, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import {
  buildSessionIcs,
  buildSessionSummary,
  type SessionInviteData,
} from "@/lib/utils/session-calendar";

const AUTHORITY_RFC =
  "RFC 5545 §3.1 (content lines, folding at 75 octets), §3.3.11 (TEXT escapes; CONTROL characters other than HTAB are not TEXT), §3.3.13 (URI); the comment of buildSessionIcs, lib/utils/session-calendar.ts";
const AUTHORITY_DECISION =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-09: a meeting link is written as the URI a browser parses it to (WHATWG URL href), and left out when it does not parse; control characters other than TAB are dropped from text; the date text reads 'martedì 17 novembre 2026, 10:30'";

// ---------------------------------------------------------------- histories

const STATUSES = [
  "scheduled",
  "in_progress",
  "completed",
  "cancelled",
  "no_show",
] as const;

/**
 * Text that reaches every escape and fold rule: the TEXT specials, each line
 * break piece, the control characters the cleaning drops, characters of 2, 3
 * and 4 octets, lone surrogates, and any code point.
 */
const textUnit = fc.oneof(
  fc.constantFrom(
    "a", "Z", " ", "1", ";", ",", "\\", ":", '"', "n",
    "\n", "\r", "\t",
    "\u0000", "\u0007", "\u000b", "\u000c", "\u001b", "\u007f",
    "è", "€", "😀", "\u0085", " ", "\ud800", "\udc00",
  ),
  fc.string({ unit: "binary", minLength: 1, maxLength: 1 }),
);
const text = (maxLength: number) => fc.string({ unit: textUnit, maxLength });

/** Characters a link's path may carry, including the ones a URI cannot. */
const linkUnit = fc.oneof(
  fc.constantFrom(..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"),
  fc.constantFrom(
    "/", "?", "=", "&", "%", "-", "_", ".", ";", ",", "~", "'", "(", ")",
    " ", "\t", "\r", "\n", "è", "😀", "\\", ":", "@", "#", "<", "\u0000",
  ),
);
const hostUnit = fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz0123456789.-");

/** The kinds of link the forms can store */
const LINK_KINDS = ["none", "empty", "url", "raw"] as const;

const MIN_TIME = Date.UTC(2000, 0, 1);
const MAX_TIME = Date.UTC(2099, 11, 31, 23, 59, 59, 999);

const historyArbitrary = fc.record({
  sessionId: fc.string({
    unit: fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz0123456789"),
    minLength: 1,
    maxLength: 25,
  }),
  title: text(200),
  names: fc.array(text(12), { maxLength: 4 }),
  linkKind: fc.constantFrom(...LINK_KINDS),
  linkHost: fc.string({ unit: hostUnit, minLength: 1, maxLength: 12 }),
  linkPath: fc.string({ unit: linkUnit, maxLength: 120 }),
  at: fc.integer({ min: MIN_TIME, max: MAX_TIME }),
  atAsString: fc.boolean(),
  durationMinutes: fc.integer({ min: 10, max: 480 }),
  sequence: fc.nat({ max: 1000 }),
  status: fc.constantFrom(...STATUSES),
  now: fc.integer({ min: MIN_TIME, max: MAX_TIME }),
});

type History = {
  sessionId: string;
  title: string;
  names: string[];
  linkKind: (typeof LINK_KINDS)[number];
  linkHost: string;
  linkPath: string;
  at: number;
  atAsString: boolean;
  durationMinutes: number;
  sequence: number;
  status: (typeof STATUSES)[number];
  now: number;
};

type Plan = { history: History; data: SessionInviteData; now: Date };

/** The session as the app passes it: the link built from its kind, the time as a Date or an ISO string */
function resolve(history: History): Plan {
  const meetingUrl =
    history.linkKind === "none"
      ? null
      : history.linkKind === "empty"
        ? ""
        : history.linkKind === "url"
          ? `https://${history.linkHost}/${history.linkPath}`
          : history.linkPath;
  const at = new Date(history.at);
  return {
    history,
    data: {
      sessionId: history.sessionId,
      title: history.title,
      scheduledAt: history.atAsString ? at.toISOString() : at,
      durationMinutes: history.durationMinutes,
      meetingUrl,
      sequence: history.sequence,
      status: history.status,
      interviewers: history.names.map((name) => ({ name })),
    },
    now: new Date(history.now),
  };
}

const LONG_TITLE = "Colloquio tecnico con esercizio dal vivo e revisione del codice ";

/** Each boundary the probes found, entered every campaign */
const constructed = [
  { name: "cancelled", enters: ["cancelled"], build: (g: History): History => ({ ...g, status: "cancelled" }) },
  { name: "link absent", enters: ["link absent"], build: (g: History): History => ({ ...g, linkKind: "none" }) },
  { name: "link empty", enters: ["link absent"], build: (g: History): History => ({ ...g, linkKind: "empty" }) },
  { name: "clean link", enters: ["link present"], build: (g: History): History => ({ ...g, linkKind: "url", linkHost: "meet.example", linkPath: "l/meetup-join/19%3a_x?context=%7b%22Tid%22%7d" }) },
  { name: "link with CRLF and a property", enters: ["link with a line break", "link present"], build: (g: History): History => ({ ...g, linkKind: "url", linkHost: "meet.example", linkPath: "a\r\nATTENDEE:mailto:x@evil.example" }) },
  { name: "link with a bare LF", enters: ["link with a line break", "link present"], build: (g: History): History => ({ ...g, linkKind: "url", linkHost: "meet.example", linkPath: "a\nDTSTART:20300101T000000Z" }) },
  { name: "link with a space", enters: ["link with a space", "link present"], build: (g: History): History => ({ ...g, linkKind: "url", linkHost: "meet.example", linkPath: "a b;c,d" }) },
  { name: "link that does not parse", enters: ["link unparseable"], build: (g: History): History => ({ ...g, linkKind: "raw", linkPath: "not a link" }) },
  { name: "title with control characters", enters: ["text with a control character"], build: (g: History): History => ({ ...g, title: "Fase\u0007tecnica\u0000\u001b\u007f\u000b\u000c" }) },
  { name: "title with CR and CRLF", enters: ["text with a CR"], build: (g: History): History => ({ ...g, title: "a\rb\r\nc\n\rd" }) },
  { name: "title with every TEXT special", enters: ["text with specials"], build: (g: History): History => ({ ...g, title: "a;b,c\\d\\ne:f\"g\th" }) },
  { name: "long title folded", enters: ["folded line"], build: (g: History): History => ({ ...g, title: LONG_TITLE.repeat(3) }) },
  { name: "line of exactly 75 octets", enters: ["line at the fold boundary"], build: (g: History): History => ({ ...g, title: "x".repeat(75 - "SUMMARY:Sessione: ".length) }) },
  { name: "line of exactly 76 octets", enters: ["line at the fold boundary", "folded line"], build: (g: History): History => ({ ...g, title: "x".repeat(76 - "SUMMARY:Sessione: ".length) }) },
  { name: "astral characters across folds", enters: ["astral character at a fold", "folded line"], build: (g: History): History => ({ ...g, title: "😀".repeat(40) }) },
  { name: "title with lone surrogates", enters: ["lone surrogate"], build: (g: History): History => ({ ...g, title: "a\ud800b\udc00c" }) },
  { name: "no interviewers", enters: ["no interviewers"], build: (g: History): History => ({ ...g, names: [] }) },
  { name: "time with milliseconds", enters: ["time with milliseconds"], build: (g: History): History => ({ ...g, at: Date.UTC(2026, 10, 17, 9, 30, 15, 999), now: Date.UTC(2026, 10, 1, 8, 0, 0, 1) }) },
  { name: "across the Rome clock change", enters: ["Rome clock change"], build: (g: History): History => ({ ...g, at: Date.UTC(2026, 9, 25, 0, 30), durationMinutes: 120 }) },
  { name: "midnight in Rome, still the day before in UTC", enters: ["Rome day differs from UTC"], build: (g: History): History => ({ ...g, at: Date.UTC(2026, 0, 10, 23, 30) }) },
];

const STATES = [
  "cancelled",
  "link absent",
  "link present",
  "link with a line break",
  "link with a space",
  "link unparseable",
  "text with a control character",
  "text with a CR",
  "text with specials",
  "folded line",
  "line at the fold boundary",
  "astral character at a fold",
  "lone surrogate",
  "no interviewers",
  "time with milliseconds",
  "Rome clock change",
  "Rome day differs from UTC",
];

/** States are read off the plan: they say what the input was, never what production did */
function reachedStates(plan: Plan): string[] {
  const h = plan.history;
  const link = expectedLink(plan.data.meetingUrl);
  const raw = plan.data.meetingUrl ?? "";
  const texts = [h.title, ...h.names];
  const rome = romeParts(h.at);
  const states: Array<[string, boolean]> = [
    ["cancelled", h.status === "cancelled"],
    ["link absent", raw === ""],
    ["link present", link !== null],
    ["link with a line break", /[\r\n]/.test(raw) && link !== null],
    ["link with a space", / /.test(raw) && link !== null],
    ["link unparseable", raw !== "" && link === null],
    ["text with a control character", texts.some((t) => CONTROL.test(t))],
    ["text with a CR", texts.some((t) => t.includes("\r"))],
    ["text with specials", /[;,\\]/.test(h.title)],
    ["folded line", octets(`SUMMARY:Sessione: ${h.title}`) > 75],
    ["line at the fold boundary", [75, 76].includes(octets(`SUMMARY:Sessione: ${h.title}`))],
    ["astral character at a fold", /[\ud800-\udbff][\udc00-\udfff]/.test(h.title) && octets(`SUMMARY:Sessione: ${h.title}`) > 75],
    ["lone surrogate", texts.some((t) => /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(t))],
    ["no interviewers", h.names.length === 0],
    ["time with milliseconds", h.at % 1000 !== 0],
    ["Rome clock change", romeOffsetMinutes(h.at) !== romeOffsetMinutes(h.at + h.durationMinutes * 60_000)],
    ["Rome day differs from UTC", rome.day !== new Date(h.at).getUTCDate()],
  ];
  return states.filter(([, entered]) => entered).map(([name]) => name);
}

const histories = {
  arbitrary: historyArbitrary,
  states: STATES,
  runs: 100,
  fixedSeeds: [20261209],
  constructed,
};

// ---------------------------------------------------------------- model

const encoder = new TextEncoder();
const octets = (value: string) => encoder.encode(value).length;

/** RFC 5545 §3.1 CONTROL, less HTAB: no TEXT value may hold one */
const CONTROL = /[\u0000-\u0008\u000a-\u001f\u007f]/;

/** Decision (B) on RFC §3.3.11: every line break is one LF, every other control character is dropped */
function cleanText(value: string): string {
  return value
    .replace(/\r\n|\r/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
}

/** Decision (A): the link a browser opens, or none when it does not parse */
function expectedLink(meetingUrl: string | null): string | null {
  if (!meetingUrl) return null;
  try {
    return new URL(meetingUrl).href;
  } catch {
    return null;
  }
}

/** RFC 5545 §3.3.5 UTC form, to the second: yyyymmddThhmmssZ */
function utcStamp(ms: number): string {
  const d = new Date(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${two(d.getUTCMonth() + 1)}${two(d.getUTCDate())}T${two(d.getUTCHours())}${two(d.getUTCMinutes())}${two(d.getUTCSeconds())}Z`;
}

const ROME_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "Europe/Rome",
  weekday: "short",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The calendar parts of an instant in Rome, from the platform's time zone data */
function romeParts(ms: number) {
  const parts = Object.fromEntries(
    ROME_PARTS.formatToParts(new Date(ms)).map((p) => [p.type, p.value]),
  );
  return {
    weekday: parts.weekday!,
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

function romeOffsetMinutes(ms: number): number {
  const p = romeParts(ms);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return Math.round((asUtc - Math.floor(ms / 60_000) * 60_000) / 60_000);
}

const WEEKDAYS: Record<string, string> = {
  Mon: "lunedì", Tue: "martedì", Wed: "mercoledì", Thu: "giovedì",
  Fri: "venerdì", Sat: "sabato", Sun: "domenica",
};
const MONTHS = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];

/** Decision (C): 'martedì 17 novembre 2026, 10:30', Rome time */
function expectedDateText(ms: number): string {
  const p = romeParts(ms);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${WEEKDAYS[p.weekday]} ${p.day} ${MONTHS[p.month - 1]} ${p.year}, ${two(p.hour)}:${two(p.minute)}`;
}

type Expected = {
  summary: string;
  text: { SUMMARY: string; DESCRIPTION: string; LOCATION: string | null };
  /** Property names in order, and the exact value of each non-TEXT property */
  properties: Array<[string, string | null]>;
};

/** The comment of buildSessionSummary: title, date and duration, link, interviewers */
function expectedSummary(plan: Plan): string {
  const h = plan.history;
  const link = expectedLink(plan.data.meetingUrl);
  const title = `Sessione: ${h.title}`;
  const lines = [
    h.status === "cancelled" ? `ANNULLATA — ${title}` : title,
    `Quando: ${expectedDateText(h.at)} (durata ${h.durationMinutes} min)`,
  ];
  if (link !== null) lines.push(`Link: ${link}`);
  if (h.names.length > 0) {
    lines.push("Intervistatori:");
    for (const name of h.names) lines.push(`- ${name}`);
  }
  return lines.join("\n");
}

function model(plan: Plan): Expected {
  const h = plan.history;
  const link = expectedLink(plan.data.meetingUrl);
  const summary = expectedSummary(plan);
  const start = Math.floor(h.at / 1000) * 1000;
  const properties: Array<[string, string | null]> = [
    ["BEGIN", "VCALENDAR"],
    ["VERSION", "2.0"],
    ["PRODID", "-//dev-recruit//Sessioni//IT"],
    ["CALSCALE", "GREGORIAN"],
    ["METHOD", "PUBLISH"],
    ["BEGIN", "VEVENT"],
    ["UID", `${h.sessionId}@dev-recruit`],
    ["DTSTAMP", utcStamp(h.now)],
    ["DTSTART", utcStamp(h.at)],
    ["DTEND", utcStamp(start + h.durationMinutes * 60_000)],
    // TEXT values: the text law judges them
    ["SUMMARY", null],
    ["DESCRIPTION", null],
    ...(link !== null
      ? ([["LOCATION", null], ["URL", link]] as Array<[string, string | null]>)
      : []),
    ["SEQUENCE", String(h.sequence)],
    ["STATUS", h.status === "cancelled" ? "CANCELLED" : "CONFIRMED"],
    ["END", "VEVENT"],
    ["END", "VCALENDAR"],
  ];
  return {
    summary,
    text: {
      SUMMARY: cleanText(`Sessione: ${h.title}`),
      DESCRIPTION: cleanText(summary),
      LOCATION: link,
    },
    properties,
  };
}

// ---------------------------------------------------------------- reading the file, as a calendar app does

/** RFC 5545 §3.1: a CRLF followed by one space or tab is removed; content lines end at CRLF */
function unfold(ics: string): string[] {
  return ics
    .replace(/\r\n[ \t]/g, "")
    .split("\r\n")
    .filter((line, index, all) => !(index === all.length - 1 && line === ""));
}

function splitProperty(line: string): [string, string] {
  const colon = line.indexOf(":");
  return colon < 0 ? [line, ""] : [line.slice(0, colon), line.slice(colon + 1)];
}

/**
 * RFC 5545 §3.3.11, strictly: `\\`, `\;`, `\,`, `\n`/`\N` are the escapes; a
 * raw `;` or `,`, a control character other than HTAB, or any other backslash
 * makes the value invalid (null).
 */
function unescapeText(value: string): string | null {
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    const c = value[i]!;
    if (c === "\\") {
      const next = value[i + 1];
      if (next === "\\" || next === ";" || next === ",") out += next;
      else if (next === "n" || next === "N") out += "\n";
      else return null;
      i += 1;
    } else if (c === ";" || c === "," || CONTROL.test(c)) {
      return null;
    } else {
      out += c;
    }
  }
  return out;
}

// ---------------------------------------------------------------- driver

/** Calls the real functions; records their strings, or the error they throw */
function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  try {
    observe("ics", buildSessionIcs(plan.data, plan.now));
  } catch (error) {
    observe("ics error", String(error));
  }
  try {
    observe("summary", buildSessionSummary(plan.data));
  } catch (error) {
    observe("summary error", String(error));
  }
}

const valueAt = (trace: ReadonlyArray<Observation>, checkpoint: string) =>
  trace.find((o) => o.checkpoint === checkpoint)?.value as string | undefined;

/** A thrown error is never a value the laws allow */
function thrown(trace: ReadonlyArray<Observation>, law: string): Verdict | undefined {
  const error = trace.find((o) => o.checkpoint.endsWith(" error"));
  return error
    ? violation(error.checkpoint, `threw: ${String(error.value)}`, law)
    : undefined;
}

// ---------------------------------------------------------------- checks, one per law

const LAW_TEXT = "text round trip";
function checkText(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  const failed = thrown(trace, LAW_TEXT);
  if (failed) return failed;
  const lines = unfold(valueAt(trace, "ics")!).map(splitProperty);
  const textOf = (name: string) => {
    const values = lines.filter(([n]) => n === name).map(([, v]) => unescapeText(v));
    return values.length === 0 ? null : values.length === 1 ? values[0] : values;
  };
  return (
    differs("ics SUMMARY", LAW_TEXT, textOf("SUMMARY"), expected.text.SUMMARY) ??
    differs("ics DESCRIPTION", LAW_TEXT, textOf("DESCRIPTION"), expected.text.DESCRIPTION) ??
    differs("ics LOCATION", LAW_TEXT, textOf("LOCATION"), expected.text.LOCATION) ??
    pass
  );
}

const LAW_LINES = "line length";
function checkLines(_plan: Plan, trace: ReadonlyArray<Observation>): Verdict {
  const failed = thrown(trace, LAW_LINES);
  if (failed) return failed;
  const ics = valueAt(trace, "ics")!;
  if (!ics.endsWith("\r\n"))
    return violation("ics", "the file does not end with CRLF", LAW_LINES);
  const physical = ics.slice(0, -2).split("\r\n");
  for (let i = 0; i < physical.length; i += 1) {
    const line = physical[i]!;
    if (/[\r\n]/.test(line))
      return violation("ics", `line ${i + 1} holds a raw CR or LF: ${JSON.stringify(line)}`, LAW_LINES);
    if (octets(line) > 75)
      return violation("ics", `line ${i + 1} is ${octets(line)} octets: ${JSON.stringify(line)}`, LAW_LINES);
    if (line === "" || (i > 0 && line.startsWith(" ") && line.length === 1))
      return violation("ics", `line ${i + 1} is empty`, LAW_LINES);
    const next = physical[i + 1];
    if (next?.startsWith(" ") && /[\ud800-\udbff]$/.test(line) && /^ [\udc00-\udfff]/.test(next))
      return violation("ics", `the fold after line ${i + 1} splits a character`, LAW_LINES);
    // Decision: fold only where needed. The next piece's first character
    // (after its one-space prefix) must not have fit on this line.
    if (next?.startsWith(" ")) {
      const firstChar = [...next.slice(1)][0] ?? "";
      if (octets(line) + octets(firstChar) <= 75)
        return violation("ics", `line ${i + 1} is folded at ${octets(line)} octets, though ${JSON.stringify(firstChar)} still fits`, LAW_LINES);
    }
  }
  return pass;
}

const LAW_EVENT = "event properties";
function checkEvent(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  const failed = thrown(trace, LAW_EVENT);
  if (failed) return failed;
  const lines = unfold(valueAt(trace, "ics")!).map(splitProperty);
  const actual = lines.map(([name, value], i): [string, string | null] => [
    name,
    expected.properties[i]?.[1] === null ? null : value,
  ]);
  return differs("ics properties", LAW_EVENT, actual, expected.properties) ?? pass;
}

const LAW_SUMMARY = "summary text";
function checkSummary(_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  const failed = thrown(trace, LAW_SUMMARY);
  if (failed) return failed;
  return differs("summary", LAW_SUMMARY, valueAt(trace, "summary"), expected.summary) ?? pass;
}

const LAW_NO_THROW = "no throw on valid input";
function checkNoThrow(_plan: Plan, trace: ReadonlyArray<Observation>): Verdict {
  return (
    thrown(trace, LAW_NO_THROW) ??
    (typeof valueAt(trace, "ics") === "string" && typeof valueAt(trace, "summary") === "string"
      ? pass
      : violation("ics", "a call returned no string", LAW_NO_THROW))
  );
}

// ---------------------------------------------------------------- calibrations: wrong answers each law must reject

const replaceIcs = (trace: ReadonlyArray<Observation>, edit: (ics: string) => string) =>
  trace.map((o) => (o.checkpoint === "ics" ? { ...o, value: edit(o.value as string) } : o));

const common = {
  histories,
  resolve,
  model: (plan: Plan) => model(plan),
  reached: (plan: Plan) => reachedStates(plan),
  driver,
};

// ---------------------------------------------------------------- the laws

describe("session calendar invite", () => {
  oracleProperty({
    ...common,
    owns: [
      "lib/utils/session-calendar.ts#buildSessionIcs",
      "lib/utils/session-calendar.ts#buildSessionSummary",
    ],
    id: "session-calendar/text-round-trip",
    law: {
      statement:
        "For every session (any title, link and interviewer names), unfolding the .ics and unescaping SUMMARY, DESCRIPTION and LOCATION gives 'Sessione: ' + title, the summary text, and the link, with each line break (CR, LF, CRLF) as LF and every control character other than TAB dropped.",
      authority: `${AUTHORITY_RFC}. ${AUTHORITY_DECISION}`,
      limits:
        "Judges the returned string; a lone surrogate stays in the string and becomes U+FFFD only when a Blob encodes it.",
    },
    check: checkText,
    calibrations: [
      {
        name: "a semicolon left unescaped",
        law: LAW_TEXT,
        history: { constructed: "title with every TEXT special" },
        corrupt: (trace) => replaceIcs(trace, (ics) => ics.replace("\\;", ";")),
      },
      {
        name: "a control character kept",
        law: LAW_TEXT,
        history: { constructed: "title with every TEXT special" },
        corrupt: (trace) => replaceIcs(trace, (ics) => ics.replace("SUMMARY:Sessione: ", "SUMMARY:Sessione: \u0007")),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: [
      "lib/utils/session-calendar.ts#buildSessionIcs",
      "lib/utils/session-calendar.ts#buildSessionSummary",
    ],
    id: "session-calendar/line-length",
    law: {
      statement:
        "For every session, every physical line of the .ics ends in CRLF, holds no other CR or LF, is at most 75 octets of UTF-8, continuation lines start with one space, and no fold falls inside a character; a content line of at most 75 octets is never folded, and every piece of a folded one but the last is full (its next character would not fit).",
      authority: `${AUTHORITY_RFC}. Decision by Paolo Bernardini (GitHub violabg), 2026-12-09: fold only where needed, as the comment of foldIcsLine says ("Folds a content line longer than 75 octets").`,
      limits: "Judges the returned string, not the bytes a Blob writes.",
    },
    check: (plan, trace) => checkLines(plan, trace),
    calibrations: [
      {
        name: "a long line left unfolded",
        law: LAW_LINES,
        history: { constructed: "long title folded" },
        corrupt: (trace) => replaceIcs(trace, (ics) => ics.replace(/\r\n /g, "")),
      },
      {
        name: "a fold inside an emoji",
        law: LAW_LINES,
        history: { constructed: "astral characters across folds" },
        corrupt: (trace) =>
          replaceIcs(trace, (ics) => ics.replace(/😀\r\n /, "\ud83d\r\n \ude00")),
      },
      {
        name: "a 75-octet line folded anyway",
        law: LAW_LINES,
        history: { constructed: "line of exactly 75 octets" },
        corrupt: (trace) => replaceIcs(trace, (ics) => ics.replace(/(SUMMARY:[^\r]{50})/, "$1\r\n ")),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: [
      "lib/utils/session-calendar.ts#buildSessionIcs",
      "lib/utils/session-calendar.ts#buildSessionSummary",
    ],
    id: "session-calendar/event-properties",
    law: {
      statement:
        "For every session, the .ics holds exactly the properties buildSessionIcs's comment lists, in order: UID {sessionId}@dev-recruit, DTSTAMP = now, DTSTART = the session time, DTEND = start + duration (UTC yyyymmddThhmmssZ, to the second), SUMMARY, DESCRIPTION, LOCATION and URL only when the link parses (URL = the link as a browser parses it), SEQUENCE, and STATUS CANCELLED only when cancelled, else CONFIRMED.",
      authority: `${AUTHORITY_RFC}. ${AUTHORITY_DECISION}`,
      limits: "TEXT values are judged by the text round trip law.",
    },
    check: checkEvent,
    calibrations: [
      {
        name: "an injected attendee",
        law: LAW_EVENT,
        history: { constructed: "clean link" },
        corrupt: (trace) => replaceIcs(trace, (ics) => ics.replace("SEQUENCE:", "ATTENDEE:mailto:x@evil.example\r\nSEQUENCE:")),
      },
      {
        name: "DTEND one minute short",
        law: LAW_EVENT,
        history: { constructed: "across the Rome clock change" },
        corrupt: (trace) => replaceIcs(trace, (ics) => ics.replace("DTEND:20261025T023000Z", "DTEND:20261025T022900Z")),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: [
      "lib/utils/session-calendar.ts#buildSessionIcs",
      "lib/utils/session-calendar.ts#buildSessionSummary",
    ],
    id: "session-calendar/summary-text",
    law: {
      statement:
        "For every session, buildSessionSummary returns the title line ('ANNULLATA — ' first when cancelled), 'Quando: <date> (durata N min)' with the date as 'martedì 17 novembre 2026, 10:30' in Europe/Rome, 'Link: <link>' only when the link parses, then 'Intervistatori:' and one '- name' line per interviewer only when there are interviewers, joined by LF.",
      authority: `Comment of buildSessionSummary and formatSessionDateTime, lib/utils/session-calendar.ts; tests/lib/utils/session-calendar.test.ts. ${AUTHORITY_DECISION}`,
      limits: "Rome's calendar parts come from the platform's time zone data.",
    },
    check: checkSummary,
    calibrations: [
      {
        name: "the runtime's 'alle ore' wording",
        law: LAW_SUMMARY,
        history: { constructed: "time with milliseconds" },
        corrupt: (trace) =>
          trace.map((o) => (o.checkpoint === "summary" ? { ...o, value: (o.value as string).replace(", 10:30", " alle ore 10:30") } : o)),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: [
      "lib/utils/session-calendar.ts#buildSessionIcs",
      "lib/utils/session-calendar.ts#buildSessionSummary",
    ],
    id: "session-calendar/no-throw",
    law: {
      statement:
        "For every valid session (a real time from 2000 to 2099, 10 to 480 minutes, any strings), buildSessionIcs and buildSessionSummary return a string instead of throwing.",
      authority: "The return types of buildSessionIcs and buildSessionSummary, lib/utils/session-calendar.ts; durationMinutes bounds in lib/schemas/session.ts",
      limits: "An invalid date is outside the domain: the database never stores one.",
    },
    check: (plan, trace) => checkNoThrow(plan, trace),
    calibrations: [
      {
        name: "a thrown RangeError",
        law: LAW_NO_THROW,
        history: { constructed: "cancelled" },
        corrupt: (trace) => [
          ...trace.filter((o) => o.checkpoint !== "ics"),
          { checkpoint: "ics error", value: "RangeError: Invalid time value" },
        ],
      },
    ],
  });
});
