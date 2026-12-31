import {
  buildMatchIcs,
  matchIcsFilename,
  type CalendarMatchInput,
} from "@/lib/calendar";

export function matchIcsAttachment(
  match: CalendarMatchInput,
  method: "PUBLISH" | "CANCEL" = "PUBLISH"
): { filename: string; content: string; contentType: string } {
  const ics = buildMatchIcs(match, { method });
  return {
    filename: matchIcsFilename(match),
    content: Buffer.from(ics, "utf8").toString("base64"),
    contentType:
      method === "CANCEL" ? "text/calendar; method=CANCEL" : "text/calendar; method=PUBLISH",
  };
}
