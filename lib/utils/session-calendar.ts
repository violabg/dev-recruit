import { addDays } from "date-fns";
import type { SessionStatus } from "@/lib/schemas";
import { APP_TIME_ZONE } from "./dates";

/**
 * Calendar helpers of sessions: day boundaries, Italian date text and the
 * .ics file. Pure and client-safe: no server import, no email anywhere.
 */

export { APP_TIME_ZONE };

export type SessionInviteData = {
  sessionId: string;
  title: string;
  scheduledAt: Date | string;
  durationMinutes: number;
  meetingUrl: string | null;
  sequence: number;
  status: SessionStatus;
  interviewers: { name: string; email?: string }[];
};

const toDate = (value: Date | string) =>
  typeof value === "string" ? new Date(value) : value;

/** 'YYYY-MM-DD' of the date in APP_TIME_ZONE. */
export function dayKey(
  date: Date | string,
  timeZone: string = APP_TIME_ZONE,
): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(toDate(date));
}

/** Key of the calendar day after the given 'YYYY-MM-DD' key */
function nextDayKey(key: string): string {
  return addDays(new Date(`${key}T00:00:00Z`), 1).toISOString().slice(0, 10);
}

/** true when date falls on the same day as now or the next day in APP_TIME_ZONE. */
export function isTodayOrTomorrow(date: Date | string, now: Date): boolean {
  const key = dayKey(date);
  const today = dayKey(now);
  return key === today || key === nextDayKey(today);
}

const SESSION_DATE_PARTS = new Intl.DateTimeFormat("it-IT", {
  timeZone: APP_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/**
 * Italian date-time text, e.g. 'martedì 17 novembre 2026, 10:30'. Built from
 * the parts, so the joiner is the same in every runtime ('alle ore' in some).
 */
export function formatSessionDateTime(date: Date | string): string {
  const p = Object.fromEntries(
    SESSION_DATE_PARTS.formatToParts(toDate(date)).map((part) => [
      part.type,
      part.value,
    ]),
  );
  return `${p.weekday} ${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}`;
}

/**
 * The meeting link as a browser opens it (WHATWG URL: line breaks and tabs
 * removed, spaces percent-encoded); null when there is none or it does not
 * parse. The .ics URL property is a URI and cannot hold a raw line break.
 */
function meetingLink(meetingUrl: string | null): string | null {
  if (!meetingUrl) return null;
  try {
    return new URL(meetingUrl).href;
  } catch {
    return null;
  }
}

/** Name of the .ics file shared by hand for a session */
export function sessionIcsFileName(phaseName: string): string {
  return `sessione-${phaseName}.ics`;
}

/** Plain-text Italian summary: title, date/time (Europe/Rome), duration, link, interviewers. */
export function buildSessionSummary(data: SessionInviteData): string {
  const title = `Sessione: ${data.title}`;
  const lines = [
    data.status === "cancelled" ? `ANNULLATA — ${title}` : title,
    `Quando: ${formatSessionDateTime(data.scheduledAt)} (durata ${data.durationMinutes} min)`,
  ];
  const link = meetingLink(data.meetingUrl);
  if (link) lines.push(`Link: ${link}`);
  if (data.interviewers.length > 0) {
    lines.push("Intervistatori:");
    for (const interviewer of data.interviewers) {
      lines.push(`- ${interviewer.name}`);
    }
  }
  return lines.join("\n");
}

/** UTC date-time of RFC 5545: yyyymmddThhmmssZ */
function icsDateTime(date: Date): string {
  return date
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z")
    .replace(/[-:]/g, "");
}

/**
 * Escapes a TEXT value: backslash, semicolon, comma and line breaks; drops the
 * other control characters, which TEXT cannot hold (RFC 5545 §3.3.11)
 */
function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
}

const encoder = new TextEncoder();
const octets = (value: string) => encoder.encode(value).length;

/** Folds a content line longer than 75 octets (CRLF + one space), never inside a character */
function foldIcsLine(line: string): string {
  if (octets(line) <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let limit = 75;
  for (const char of line) {
    if (octets(current) + octets(char) > limit) {
      parts.push(current);
      current = "";
      // Continuation lines start with a space, which counts as one octet
      limit = 74;
    }
    current += char;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/**
 * VCALENDAR (PRODID '-//dev-recruit//Sessioni//IT', METHOD:PUBLISH) with one
 * VEVENT: UID '{sessionId}@dev-recruit', DTSTAMP, DTSTART/DTEND UTC,
 * SUMMARY 'Sessione: {title}', DESCRIPTION = summary, LOCATION/URL = the
 * meeting link as a browser opens it (left out when it does not parse),
 * SEQUENCE = sequence, STATUS CANCELLED when cancelled else CONFIRMED.
 */
export function buildSessionIcs(
  data: SessionInviteData,
  now: Date = new Date(),
): string {
  const start = toDate(data.scheduledAt);
  const end = new Date(start.getTime() + data.durationMinutes * 60 * 1000);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//dev-recruit//Sessioni//IT",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${data.sessionId}@dev-recruit`,
    `DTSTAMP:${icsDateTime(now)}`,
    `DTSTART:${icsDateTime(start)}`,
    `DTEND:${icsDateTime(end)}`,
    `SUMMARY:${escapeIcsText(`Sessione: ${data.title}`)}`,
    `DESCRIPTION:${escapeIcsText(buildSessionSummary(data))}`,
  ];
  const link = meetingLink(data.meetingUrl);
  if (link) {
    lines.push(`LOCATION:${escapeIcsText(link)}`);
    lines.push(`URL:${link}`);
  }
  lines.push(
    `SEQUENCE:${data.sequence}`,
    `STATUS:${data.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  );

  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}
