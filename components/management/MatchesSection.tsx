"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { CalendarPlus, ChevronDown, ChevronUp } from "lucide-react";
import MatchManageRow from "./MatchManageRow";
import MatchForm from "./MatchForm";
import { useRegisterPullToRefresh } from "@/components/PullToRefresh";
import { useI18n } from "@/contexts/LocaleContext";
import * as dataService from "@/lib/dataService";
import { isMatchCancelled } from "@/lib/matchCancelled";
import type { MatchDTO } from "@/lib/types";

interface MatchesSectionProps {
  initialMatches: MatchDTO[];
  dbAvailable: boolean;
  shuttlecockFeePerHour: number;
}

function sortMatches(all: MatchDTO[]): { upcoming: MatchDTO[]; past: MatchDTO[] } {
  const now = new Date();
  const upcoming = all
    .filter((m) => new Date(m.scheduledAt) >= now)
    .sort((a, b) => {
      const aCancelled = isMatchCancelled(a) ? 1 : 0;
      const bCancelled = isMatchCancelled(b) ? 1 : 0;
      if (aCancelled !== bCancelled) return aCancelled - bCancelled;
      return new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
    });
  const past = all
    .filter((m) => new Date(m.scheduledAt) < now)
    .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());
  return { upcoming, past };
}

export default function MatchesSection({
  initialMatches,
  dbAvailable,
  shuttlecockFeePerHour,
}: MatchesSectionProps) {
  const { t } = useI18n();
  const [matches, setMatches] = useState<MatchDTO[]>(initialMatches);
  const [activeTab, setActiveTab] = useState<"upcoming" | "past">("upcoming");
  const [showForm, setShowForm] = useState(false);
  const [cloneFrom, setCloneFrom] = useState<MatchDTO | null>(null);
  const formPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (dbAvailable) {
      setMatches(initialMatches);
      return;
    }
    dataService.getMatches().then(setMatches);
  }, [dbAvailable, initialMatches]);

  const refreshMatches = useCallback(async () => {
    const next = await dataService.getMatches();
    setMatches(next);
  }, []);

  useRegisterPullToRefresh(refreshMatches);

  function closeForm() {
    setShowForm(false);
    setCloneFrom(null);
  }

  function toggleCreate() {
    if (showForm) {
      closeForm();
      return;
    }
    setCloneFrom(null);
    setShowForm(true);
  }

  function handleClone(match: MatchDTO) {
    setCloneFrom(match);
    setShowForm(true);
    requestAnimationFrame(() => {
      formPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function handleSaved(created: MatchDTO[]) {
    setMatches((prev) => {
      const existing = new Map(prev.map((m) => [m.id, m]));
      for (const m of created) existing.set(m.id, m);
      return Array.from(existing.values());
    });
    closeForm();
  }

  function handleDeleted(id: number) {
    setMatches((prev) => prev.filter((m) => m.id !== id));
  }

  function handleUpdated(m: MatchDTO) {
    setMatches((prev) => prev.map((x) => (x.id === m.id ? m : x)));
  }

  const { upcoming, past } = sortMatches(matches);
  const list = activeTab === "upcoming" ? upcoming : past;

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="tet-section-title">Matches</h2>
        <button
          onClick={toggleCreate}
          className="tet-btn-primary"
        >
          <CalendarPlus size={15} />
          {showForm ? (
            <>
              Cancel <ChevronUp size={13} />
            </>
          ) : (
            <>
              Create <ChevronDown size={13} />
            </>
          )}
        </button>
      </div>

      {showForm && (
        <div ref={formPanelRef} className="mb-4 tet-panel">
          {cloneFrom && (
            <p className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
              {t("management.cloneTitle")}
            </p>
          )}
          <MatchForm
            key={cloneFrom ? `clone-${cloneFrom.id}` : "new"}
            prefill={
              cloneFrom
                ? {
                    title: cloneFrom.title,
                    venue: cloneFrom.venue,
                    scheduledAt: cloneFrom.scheduledAt,
                    isRecurring: cloneFrom.isRecurring,
                    isTournament: cloneFrom.isTournament,
                    registrationClosesAt: cloneFrom.registrationClosesAt,
                    maxPlayers: cloneFrom.maxPlayers,
                  }
                : undefined
            }
            onSaved={handleSaved}
            onCancel={closeForm}
          />
        </div>
      )}

      {/* Tabs */}
      <div className="tet-tab-bar rounded-t-2xl overflow-hidden mb-0">
        {(["upcoming", "past"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`tet-tab ${activeTab === tab ? "tet-tab-active" : "tet-tab-inactive"}`}
          >
            {tab === "upcoming"
              ? t("home.tabUpcoming", { count: upcoming.length })
              : t("home.tabPast", { count: past.length })}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="tet-empty rounded-b-2xl border border-t-0 border-solid border-amber-200/50 dark:border-amber-900/40">
          {activeTab === "upcoming" ? t("home.noUpcoming") : t("home.noPast")}
        </p>
      ) : (
        <div className="space-y-2 pt-3">
          {list.map((m) => (
            <MatchManageRow
              key={m.id}
              match={m}
              shuttlecockFeePerHour={shuttlecockFeePerHour}
              onUpdated={handleUpdated}
              onDeleted={handleDeleted}
              onClone={handleClone}
            />
          ))}
        </div>
      )}
    </section>
  );
}
