// How values read on the page. The copy is English, so everything is formatted in `en`,
// whatever the browser's language. Dates use the viewer's time zone, which only the browser
// knows: formatting one while rendering on the server would show the server's.

const LOCALE = "en";

const lists = new Intl.ListFormat(LOCALE, { type: "conjunction" });
const ordinals = new Intl.PluralRules(LOCALE, { type: "ordinal" });
const ORDINAL_SUFFIXES: Record<string, string> = { one: "st", two: "nd", few: "rd", other: "th" };
const numbers = new Intl.NumberFormat(LOCALE);

/** The viewer's time zone. Throws outside the browser, where it would be the server's. */
function viewerTimeZone(): string {
  if (typeof document === "undefined") {
    throw new Error("Dates are formatted in the browser, in the viewer's time zone.");
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export interface DateOptions {
  /** Tests pin it; pages leave it to the viewer's. */
  timeZone?: string;
}

/** "Dec 13", or "Dec 13, 2025" when it isn't this year where the viewer is. */
export function shortDate(
  iso: string,
  { timeZone = viewerTimeZone(), now = Date.now() }: DateOptions & { now?: number } = {},
): string {
  const yearOf = (time: number | Date) =>
    new Intl.DateTimeFormat(LOCALE, { timeZone, year: "numeric" }).format(time);
  const date = new Date(iso);
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    month: "short",
    day: "numeric",
    ...(yearOf(date) !== yearOf(now) && { year: "numeric" }),
  }).format(date);
}

/** "Dec 13, 2026, 4:05 PM": when something happened, for the admin pages. */
export function dateTime(iso: string, { timeZone = viewerTimeZone() }: DateOptions = {}): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

/** "1,500,000". */
export const formatNumber = (n: number): string => numbers.format(n);

/** "Ana", "Ana and Ben", "Ana, Ben, and Cal". */
export const listOf = (items: readonly string[]): string => lists.format(items);

/** 1 → "1st", 2 → "2nd", 3 → "3rd", 11 → "11th". */
export const ordinal = (n: number): string => `${n}${ORDINAL_SUFFIXES[ordinals.select(n)]}`;

/** "1 hour", "3 hours". `pluralForm` for nouns that don't just add an "s". */
export function plural(n: number, singular: string, pluralForm = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

/** "$12". Budgets and prices are whole dollars. */
export const money = (amount: number): string => `$${amount}`;
