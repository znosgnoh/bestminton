/** When hours are not set yet, calendar events default to a 2-hour session. */
export const DEFAULT_MATCH_DURATION_HOURS = 2;

export type CalendarMatchInput = {
  id: number;
  title: string;
  venue: string;
  scheduledAt: Date | string;
  hours?: number | null;
  cancelledAt?: Date | string | null;
};

export type CalendarLinks = {
  icsUrl: string;
  googleUrl: string;
  outlookUrl: string;
};

function asDate(value: Date | string): Date {
  return typeof value === "string" ? new Date(value) : value;
}

export function matchDurationHours(hours?: number | null): number {
  return hours != null && hours > 0 ? hours : DEFAULT_MATCH_DURATION_HOURS;
}

export function matchEndAt(scheduledAt: Date | string, hours?: number | null): Date {
  const start = asDate(scheduledAt);
  return new Date(start.getTime() + matchDurationHours(hours) * 60 * 60 * 1000);
}

export function matchCalendarUid(matchId: number): string {
  return `bestminton-match-${matchId}@bestminton`;
}

/** UTC stamp `YYYYMMDDTHHMMSSZ` used by ICS and Google Calendar. */
export function toCalendarUtcStamp(value: Date | string): string {
  return asDate(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n/g, "\n")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function foldIcsLine(line: string): string {
  if (line.length <= 75) return line;
  const chunks: string[] = [];
  let remaining = line;
  chunks.push(remaining.slice(0, 75));
  remaining = remaining.slice(75);
  while (remaining.length > 0) {
    chunks.push(` ${remaining.slice(0, 74)}`);
    remaining = remaining.slice(74);
  }
  return chunks.join("\r\n");
}

function icsLines(lines: string[]): string {
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

export function resolveAppOrigin(baseUrl = ""): string {
  if (baseUrl) return baseUrl.replace(/\/$/, "");
  if (typeof window !== "undefined") return window.location.origin;
  const raw = process.env.APP_BASE_URL?.trim() || "http://localhost:3000";
  return raw.replace(/\/$/, "");
}

export function matchCalendarLinks(
  matchId: number,
  match: Omit<CalendarMatchInput, "id">,
  baseUrl = ""
): CalendarLinks {
  const origin = resolveAppOrigin(baseUrl);
  const icsUrl = `${origin}/api/matches/${matchId}/calendar`;
  const start = asDate(match.scheduledAt);
  const end = matchEndAt(start, match.hours);
  const details = `Bestminton session. Register: ${origin}/matches/${matchId}`;
  const google = new URL("https://calendar.google.com/calendar/render");
  google.searchParams.set("action", "TEMPLATE");
  google.searchParams.set("text", match.title);
  google.searchParams.set("dates", `${toCalendarUtcStamp(start)}/${toCalendarUtcStamp(end)}`);
  google.searchParams.set("details", details);
  google.searchParams.set("location", match.venue.replace(/\s+/g, " ").trim());

  const outlook = new URL("https://outlook.live.com/calendar/0/deeplink/compose");
  outlook.searchParams.set("path", "/calendar/action/compose");
  outlook.searchParams.set("rru", "addevent");
  outlook.searchParams.set("subject", match.title);
  outlook.searchParams.set("startdt", start.toISOString());
  outlook.searchParams.set("enddt", end.toISOString());
  outlook.searchParams.set("body", details);
  outlook.searchParams.set("location", match.venue.replace(/\s+/g, " ").trim());

  return { icsUrl, googleUrl: google.toString(), outlookUrl: outlook.toString() };
}

export function serverMatchCalendarLinks(match: CalendarMatchInput): CalendarLinks {
  return matchCalendarLinks(match.id, match, resolveAppOrigin());
}

export function buildMatchIcs(
  match: CalendarMatchInput,
  options?: { method?: "PUBLISH" | "CANCEL"; now?: Date; baseUrl?: string }
): string {
  const cancelled = Boolean(match.cancelledAt) || options?.method === "CANCEL";
  const method = cancelled ? "CANCEL" : (options?.method ?? "PUBLISH");
  const start = asDate(match.scheduledAt);
  const end = matchEndAt(start, match.hours);
  const now = options?.now ?? new Date();
  const matchUrl = `${resolveAppOrigin(options?.baseUrl)}/matches/${match.id}`;
  const description = cancelled
    ? `This Bestminton session was cancelled. ${matchUrl}`
    : `Bestminton session. Register: ${matchUrl}`;
  const sequence = cancelled ? 1 : 0;

  return icsLines([
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Bestminton//Match Calendar//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:${matchCalendarUid(match.id)}`,
    `DTSTAMP:${toCalendarUtcStamp(now)}`,
    `DTSTART:${toCalendarUtcStamp(start)}`,
    `DTEND:${toCalendarUtcStamp(end)}`,
    `SUMMARY:${escapeIcsText(cancelled ? `Cancelled: ${match.title}` : match.title)}`,
    `LOCATION:${escapeIcsText(match.venue.replace(/\s+/g, " ").trim())}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `URL:${matchUrl}`,
    `SEQUENCE:${sequence}`,
    cancelled ? "STATUS:CANCELLED" : "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ]);
}

export function matchIcsFilename(match: Pick<CalendarMatchInput, "id" | "title">): string {
  const slug = match.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `${slug || "match"}-${match.id}.ics`;
}

