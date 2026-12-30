import type { CalendarLinks } from "@/lib/calendar";
import type { RenderedEmail } from "../types";
import { formatMatchDateTime, renderBilingualEmail } from "./layout";

function calendarBlock(links: CalendarLinks | undefined, locale: "vi" | "en"): string {
  if (!links) return "";
  if (locale === "vi") {
    return `
      <p><strong>Thêm vào lịch</strong></p>
      <p><a href="${links.googleUrl}">Google Calendar</a></p>
      <p><a href="${links.icsUrl}">Tải file lịch (.ics)</a></p>
      <p><a href="${links.outlookUrl}">Outlook</a></p>
    `;
  }
  return `
    <p><strong>Add to calendar</strong></p>
    <p><a href="${links.googleUrl}">Google Calendar</a></p>
    <p><a href="${links.icsUrl}">Download calendar file (.ics)</a></p>
    <p><a href="${links.outlookUrl}">Outlook</a></p>
  `;
}

export function renderMatchEmail(input: {
  recipientName: string;
  title: string;
  venue: string;
  scheduledAt: Date;
  matchUrl: string;
  kind: "created" | "reminder-96h" | "reminder-48h";
  calendarLinks?: CalendarLinks;
}): RenderedEmail {
  const when = formatMatchDateTime(input.scheduledAt);
  const urgencyVi =
    input.kind === "reminder-96h"
      ? "<p><strong>Còn 4 ngày nữa!</strong></p>"
      : input.kind === "reminder-48h"
        ? "<p><strong>Còn 2 ngày nữa!</strong></p>"
        : "";
  const urgencyEn =
    input.kind === "reminder-96h"
      ? "<p><strong>4 days left!</strong></p>"
      : input.kind === "reminder-48h"
        ? "<p><strong>2 days left!</strong></p>"
        : "";
  const headingVi = input.kind === "created" ? "Trận cầu lông mới" : "Nhắc đăng ký trận";
  const headingEn =
    input.kind === "created" ? "New badminton session" : "Match registration reminder";

  return renderBilingualEmail({
    subject:
      input.kind === "created"
        ? `[Bestminton] Trận mới / New match: ${input.title}`
        : `[Bestminton] Nhắc trận / Reminder: ${input.title}`,
    bodyVi: `
      <p>Xin chào ${input.recipientName},</p>
      ${urgencyVi}
      <p><strong>${headingVi}</strong></p>
      <ul>
        <li>${input.title}</li>
        <li>${input.venue}</li>
        <li>${when.vi}</li>
      </ul>
      <p><a href="${input.matchUrl}">Đăng ký ngay</a></p>
      ${calendarBlock(input.calendarLinks, "vi")}
    `,
    bodyEn: `
      <p>Hi ${input.recipientName},</p>
      ${urgencyEn}
      <p><strong>${headingEn}</strong></p>
      <ul>
        <li>${input.title}</li>
        <li>${input.venue}</li>
        <li>${when.en}</li>
      </ul>
      <p><a href="${input.matchUrl}">Register now</a></p>
      ${calendarBlock(input.calendarLinks, "en")}
    `,
  });
}

export function renderMatchCancelledEmail(input: {
  recipientName: string;
  title: string;
  venue: string;
  scheduledAt: Date;
  matchUrl: string;
}): RenderedEmail {
  const when = formatMatchDateTime(input.scheduledAt);
  return renderBilingualEmail({
    subject: `[Bestminton] Trận đã hủy / Match cancelled: ${input.title}`,
    bodyVi: `
      <p>Xin chào ${input.recipientName},</p>
      <p><strong>Trận cầu lông đã bị hủy</strong></p>
      <ul>
        <li>${input.title}</li>
        <li>${input.venue}</li>
        <li>${when.vi}</li>
      </ul>
      <p>Bạn đã đăng ký trận này. Không cần đến sân.</p>
      <p><a href="${input.matchUrl}">Xem trận</a></p>
    `,
    bodyEn: `
      <p>Hi ${input.recipientName},</p>
      <p><strong>This badminton session was cancelled</strong></p>
      <ul>
        <li>${input.title}</li>
        <li>${input.venue}</li>
        <li>${when.en}</li>
      </ul>
      <p>You were registered for this match. You do not need to come to the court.</p>
      <p><a href="${input.matchUrl}">View match</a></p>
    `,
  });
}
