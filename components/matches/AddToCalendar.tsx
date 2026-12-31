"use client";

import { CalendarPlus } from "lucide-react";
import { useI18n } from "@/contexts/LocaleContext";
import {
  buildMatchIcs,
  matchCalendarLinks,
  matchIcsFilename,
  type CalendarMatchInput,
} from "@/lib/calendar";

interface AddToCalendarProps {
  match: CalendarMatchInput;
  dbAvailable: boolean;
}

function downloadIcs(match: CalendarMatchInput) {
  const ics = buildMatchIcs(match);
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = matchIcsFilename(match);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function AddToCalendar({ match, dbAvailable }: AddToCalendarProps) {
  const { t } = useI18n();
  const links = matchCalendarLinks(match.id, match);
  const icsHref = dbAvailable ? links.icsUrl : undefined;

  return (
    <div className="mt-4 space-y-2">
      <p className="text-xs font-medium text-gray-600 dark:text-gray-400">
        {t("matches.addToCalendar")}
      </p>
      <div className="flex flex-wrap gap-2">
        {icsHref ? (
          <a href={icsHref} className="tet-btn-ghost min-h-11 px-3 py-2 text-xs">
            <CalendarPlus size={14} />
            {t("matches.calendarFile")}
          </a>
        ) : (
          <button
            type="button"
            className="tet-btn-ghost min-h-11 px-3 py-2 text-xs"
            onClick={() => downloadIcs(match)}
          >
            <CalendarPlus size={14} />
            {t("matches.calendarFile")}
          </button>
        )}
        <a
          href={links.googleUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="tet-btn-ghost min-h-11 px-3 py-2 text-xs"
        >
          {t("matches.googleCalendar")}
        </a>
        <a
          href={links.outlookUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="tet-btn-ghost min-h-11 px-3 py-2 text-xs"
        >
          {t("matches.outlookCalendar")}
        </a>
      </div>
    </div>
  );
}
