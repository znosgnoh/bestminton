import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildMatchIcs,
  escapeIcsText,
  matchCalendarLinks,
  matchEndAt,
  toCalendarUtcStamp,
} from "./calendar";

const match = {
  id: 12,
  title: "Tuesday Night, Court",
  venue: "Hall A\nCourt 2",
  scheduledAt: "2026-09-10T10:00:00.000Z",
  hours: null as number | null,
};

describe("calendar helpers", () => {
  it("defaults unset duration to 2 hours", () => {
    assert.equal(matchEndAt(match.scheduledAt, null).toISOString(), "2026-09-10T12:00:00.000Z");
    assert.equal(matchEndAt(match.scheduledAt, 1.5).toISOString(), "2026-09-10T11:30:00.000Z");
  });

  it("formats UTC stamps without punctuation", () => {
    assert.equal(toCalendarUtcStamp(match.scheduledAt), "20260910T100000Z");
  });

  it("escapes ICS text", () => {
    assert.equal(escapeIcsText("A, B; C\\D\nE"), "A\\, B\\; C\\\\D\\nE");
  });

  it("builds a publish ICS with stable UID", () => {
    const ics = buildMatchIcs(match, { now: new Date("2026-09-01T00:00:00.000Z") });
    assert.match(ics, /BEGIN:VCALENDAR/);
    assert.match(ics, /METHOD:PUBLISH/);
    assert.match(ics, /UID:bestminton-match-12@bestminton/);
    assert.match(ics, /DTSTART:20260910T100000Z/);
    assert.match(ics, /DTEND:20260910T120000Z/);
    assert.match(ics, /SUMMARY:Tuesday Night\\, Court/);
    assert.match(ics, /LOCATION:Hall A Court 2/);
    assert.match(ics, /STATUS:CONFIRMED/);
  });

  it("builds a cancel ICS when cancelledAt is set", () => {
    const ics = buildMatchIcs(
      { ...match, cancelledAt: "2026-09-09T00:00:00.000Z" },
      { now: new Date("2026-09-09T00:00:00.000Z") }
    );
    assert.match(ics, /METHOD:CANCEL/);
    assert.match(ics, /STATUS:CANCELLED/);
    assert.match(ics, /SEQUENCE:1/);
    assert.match(ics, /SUMMARY:Cancelled: Tuesday Night\\, Court/);
  });

  it("builds Google and Outlook add-event URLs", () => {
    const links = matchCalendarLinks(12, match, "https://app.example");
    assert.equal(links.icsUrl, "https://app.example/api/matches/12/calendar");
    assert.match(links.googleUrl, /calendar\.google\.com/);
    assert.match(links.googleUrl, /20260910T100000Z%2F20260910T120000Z/);
    assert.match(links.outlookUrl, /outlook\.live\.com/);
  });
});
