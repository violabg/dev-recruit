/**
 * Every date shown to a person goes through these formats: Italian, in the
 * app time zone (Europe/Rome), whatever the server's own zone is. Pick the
 * format by what the reader needs, never build a new one inline.
 */

/** Days and displayed times are always those of Rome */
export const APP_TIME_ZONE = "Europe/Rome";

export type DateInput = Date | string | number;

const formatter = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("it-IT", { timeZone: APP_TIME_ZONE, ...options });

const NUMERIC_DATE = formatter({ day: "2-digit", month: "2-digit", year: "numeric" });
const NUMERIC_DATE_TIME = formatter({ dateStyle: "short", timeStyle: "short" });
const NUMERIC_DATE_SECONDS = formatter({ dateStyle: "short", timeStyle: "medium" });
const DAY_MONTH = formatter({ day: "numeric", month: "short" });
const SHORT_DATE = formatter({ day: "numeric", month: "short", year: "numeric" });
const LONG_DATE = formatter({ day: "numeric", month: "long", year: "numeric" });
const TIME = formatter({ hour: "2-digit", minute: "2-digit" });
const WEEKDAY = formatter({ weekday: "long", day: "numeric", month: "long" });

const toDate = (value: DateInput) =>
  value instanceof Date ? value : new Date(value);

/** 05/12/2026: tables and dense lists */
export const formatDate = (value: DateInput) => NUMERIC_DATE.format(toDate(value));

/** 05/12/26, 14:30: tables where the time matters (logins, admin rows) */
export const formatDateTime = (value: DateInput) =>
  NUMERIC_DATE_TIME.format(toDate(value));

/** 05/12/26, 14:30:12: logs */
export const formatTimestamp = (value: DateInput) =>
  NUMERIC_DATE_SECONDS.format(toDate(value));

/** 5 dic: timelines inside the current year */
export const formatDayMonth = (value: DateInput) => DAY_MONTH.format(toDate(value));

/** 5 dic 2026 */
export const formatShortDate = (value: DateInput) => SHORT_DATE.format(toDate(value));

/** 5 dicembre 2026: detail pages */
export const formatLongDate = (value: DateInput) => LONG_DATE.format(toDate(value));

/** 14:30 */
export const formatTime = (value: DateInput) => TIME.format(toDate(value));

/** 5 dicembre 2026, 14:30 */
export const formatLongDateTime = (value: DateInput) =>
  `${formatLongDate(value)}, ${formatTime(value)}`;

/** 5 dic, 14:30 */
export const formatDayMonthTime = (value: DateInput) =>
  `${formatDayMonth(value)}, ${formatTime(value)}`;

/** sabato 5 dicembre: agenda day headings */
export const formatWeekday = (value: DateInput) => WEEKDAY.format(toDate(value));

/** A nullable date, or a dash */
export function formatOptional(
  value: DateInput | null | undefined,
  format: (value: DateInput) => string = formatDate,
  empty = "—",
): string {
  return value == null || value === "" ? empty : format(value);
}
