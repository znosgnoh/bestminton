"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, MapPin, Clock, Calendar } from "lucide-react";
import { MatchDetailSkeleton } from "@/components/ui/Skeleton";
import AdminPinModal from "@/components/ui/AdminPinModal";
import MemberRoster from "@/components/matches/MemberRoster";
import RegistrationCountdown from "@/components/matches/RegistrationCountdown";
import RegistrationRow from "@/components/matches/RegistrationRow";
import SettleForm from "@/components/matches/SettleForm";
import TournamentBadge from "@/components/matches/TournamentBadge";
import AddToCalendar from "@/components/matches/AddToCalendar";
import { isMatchCancelled } from "@/lib/matchCancelled";
import { useRegisterPullToRefresh } from "@/components/PullToRefresh";
import { YouTubeUrlEditor } from "@/components/ui/YouTubeVideo";
import { useI18n } from "@/contexts/LocaleContext";
import { useAdminPin } from "@/hooks/useAdminPin";
import * as dataService from "@/lib/dataService";
import { formatLocal } from "@/lib/datetime";
import {
  isMatchAtCapacity,
  matchHeadcount,
  slotsRemaining,
} from "@/lib/matchCapacity";
import type { MatchDTO, MemberDTO, RegistrationDTO } from "@/lib/types";

interface MatchDetailClientProps {
  matchId: number;
  initialMatch: MatchDTO | null;
  initialMembers: MemberDTO[];
  dbAvailable: boolean;
  currencyCode: string;
  shuttlecockFeePerHour: number;
  isManage: boolean;
}

function formatDate(iso: string): string {
  return formatLocal(iso, "en", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatTime(iso: string): string {
  return formatLocal(iso, "en", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function MatchDetailClientInner({
  matchId,
  initialMatch,
  initialMembers,
  dbAvailable,
  currencyCode,
  shuttlecockFeePerHour,
  isManage,
}: MatchDetailClientProps) {
  const searchParams = useSearchParams();
  const isManageMode = isManage || searchParams.get("manage") === "1";
  const { t } = useI18n();
  const { unlocked, pinRequired, checking, unlock } = useAdminPin();

  const [match, setMatch] = useState<MatchDTO | null>(initialMatch);
  const [allMembers, setAllMembers] = useState<MemberDTO[]>(initialMembers);
  const [registrations, setRegistrations] = useState<RegistrationDTO[]>(
    initialMatch?.registrations ?? []
  );
  const [loading, setLoading] = useState(!dbAvailable);
  const [deadlineClosed, setDeadlineClosed] = useState(() => {
    const closes = initialMatch?.registrationClosesAt;
    return closes != null && new Date(closes).getTime() <= Date.now();
  });

  useEffect(() => {
    if (dbAvailable) {
      setMatch(initialMatch);
      setAllMembers(initialMembers);
      setRegistrations(initialMatch?.registrations ?? []);
      const closes = initialMatch?.registrationClosesAt;
      setDeadlineClosed(closes != null && new Date(closes).getTime() <= Date.now());
      setLoading(false);
      return;
    }
    Promise.all([dataService.getMatch(matchId), dataService.getMembers()]).then(
      ([m, members]) => {
        setMatch(m);
        setAllMembers(members);
        setRegistrations(m?.registrations ?? []);
        const closes = m?.registrationClosesAt;
        setDeadlineClosed(closes != null && new Date(closes).getTime() <= Date.now());
        setLoading(false);
      }
    );
  }, [matchId, dbAvailable, initialMatch, initialMembers]);

  const refreshMatch = useCallback(async () => {
    const [m, members] = await Promise.all([
      dataService.getMatch(matchId),
      dataService.getMembers(),
    ]);
    setMatch(m);
    setAllMembers(members);
    setRegistrations(m?.registrations ?? []);
  }, [matchId]);

  useRegisterPullToRefresh(refreshMatch);

  function handleRegistrationUpdated(updated: RegistrationDTO) {
    setRegistrations((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
  }

  if (loading || checking) {
    return <MatchDetailSkeleton />;
  }

  if (!match) {
    return (
      <div className="mx-auto max-w-lg px-4 py-4 space-y-4">
        <Link href="/" className="tet-link">
          <ArrowLeft size={15} />
          All Matches
        </Link>
        <div className="tet-card p-8 text-center">
          <p className="text-sm text-gray-600 dark:text-gray-400">Match not found.</p>
        </div>
      </div>
    );
  }

  const isPast = new Date(match.scheduledAt) < new Date();
  const cancelled = isMatchCancelled(match);
  const registrationClosed =
    match.registrationClosesAt != null &&
    (deadlineClosed || new Date(match.registrationClosesAt).getTime() <= Date.now());
  const canManageAsCaptain = (isManageMode || unlocked) && (!pinRequired || unlocked);
  const canEditRegistration =
    !cancelled && ((!isPast && !registrationClosed) || canManageAsCaptain);
  const needsCaptainPin =
    (isPast || registrationClosed) && pinRequired && !unlocked && isManageMode;
  const totalHeadcount = matchHeadcount(registrations);
  const matchFull = isMatchAtCapacity(match.maxPlayers, totalHeadcount);
  const canRegisterNew = canEditRegistration && (!matchFull || canManageAsCaptain);
  const slotsLeft = slotsRemaining(match.maxPlayers, totalHeadcount);

  return (
    <div className="mx-auto max-w-lg px-4 py-4 space-y-4">
      <AdminPinModal
        open={needsCaptainPin}
        title="Enter Captain PIN"
        onSubmit={unlock}
        onCancel={() => {
          window.location.href = "/management";
        }}
      />

      <Link href="/" className="tet-link">
        <ArrowLeft size={15} />
        All Matches
      </Link>

      {cancelled && (
        <div className="tet-alert-info">
          <p className="text-sm font-medium">{t("matches.matchCancelled")}</p>
          <p className="mt-1 text-sm">{t("matches.matchCancelledHint")}</p>
        </div>
      )}

      {isPast && !canManageAsCaptain && !cancelled && (
        <div className="tet-alert-info">
          <p className="text-sm">
            To update who played or settle costs, open this match from{" "}
            <Link href="/management" className="tet-link-accent font-medium">
              Management
            </Link>{" "}
            or use{" "}
            <Link href={`/matches/${match.id}?manage=1`} className="tet-link-accent font-medium">
              settle view
            </Link>
            .
          </p>
        </div>
      )}

      {!isPast && !cancelled && registrationClosed && !canManageAsCaptain && (
        <div className="tet-alert-info">
          <p className="text-sm">{t("matches.registrationClosedCaptainHint")}</p>
        </div>
      )}

      {!isPast && !cancelled && matchFull && !canManageAsCaptain && (
        <div className="tet-alert-info">
          <p className="text-sm">{t("matches.matchFullHint")}</p>
        </div>
      )}

      <div className={`${match.isTournament ? "tournament-card" : "tet-card"} p-5`}>
        {match.isTournament && (
          <>
            <span
              className="tournament-ember pointer-events-none absolute -top-12 right-0 h-36 w-44 rounded-full bg-orange-400/30 blur-3xl"
              aria-hidden
            />
            <span
              className="pointer-events-none absolute -bottom-10 left-0 h-28 w-32 rounded-full bg-red-500/15 blur-3xl"
              aria-hidden
            />
          </>
        )}
        <div className="relative flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-2">
            {match.isTournament && <TournamentBadge size="md" />}
            <h1
              className={`font-heading text-xl font-bold leading-tight ${
                match.isTournament
                  ? "text-orange-950 dark:text-orange-50"
                  : "text-gray-900 dark:text-gray-100"
              }`}
            >
              {match.title}
            </h1>
          </div>
          {cancelled ? (
            <span className="tet-badge-cancelled">{t("common.cancelledBadge")}</span>
          ) : isPast ? (
            <span className="tet-badge-past">{t("common.pastBadge")}</span>
          ) : (
            <span className="tet-badge-upcoming">{t("common.upcomingBadge")}</span>
          )}
        </div>
        <div
          className={`relative mt-3 space-y-1.5 text-sm ${
            match.isTournament
              ? "text-orange-900/75 dark:text-orange-100/75"
              : "text-gray-600 dark:text-gray-400"
          }`}
        >
          <div className="flex items-center gap-2">
            <MapPin
              size={14}
              className={`shrink-0 ${
                match.isTournament
                  ? "text-orange-500 dark:text-orange-400"
                  : "text-amber-600 dark:text-amber-400"
              }`}
            />
            <span className="whitespace-pre-line">{match.venue}</span>
          </div>
          <div className="flex items-center gap-2">
            <Calendar
              size={14}
              className={`shrink-0 ${
                match.isTournament
                  ? "text-orange-500 dark:text-orange-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            />
            {formatDate(match.scheduledAt)}
          </div>
          <div className="flex items-center gap-2">
            <Clock
              size={14}
              className={`shrink-0 ${
                match.isTournament
                  ? "text-orange-500 dark:text-orange-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            />
            {formatTime(match.scheduledAt)}
          </div>
        </div>
        {!cancelled && (
          <AddToCalendar
            match={{
              id: match.id,
              title: match.title,
              venue: match.venue,
              scheduledAt: match.scheduledAt,
              hours: match.hours,
              cancelledAt: match.cancelledAt,
            }}
            dbAvailable={dbAvailable}
          />
        )}
      </div>

      {match.registrationClosesAt && !isPast && !cancelled && (
        <RegistrationCountdown
          closesAt={match.registrationClosesAt}
          onClosedChange={setDeadlineClosed}
        />
      )}

      <YouTubeUrlEditor
        url={match.youtubeUrl}
        editable={isManageMode && canManageAsCaptain}
        onSave={async (youtubeUrl) => {
          const updated = await dataService.saveMatchYoutubeUrl(match.id, youtubeUrl);
          setMatch(updated);
        }}
      />

      <MemberRoster
        matchId={match.id}
        allMembers={allMembers}
        registrations={registrations}
        setRegistrations={setRegistrations}
        isPast={isPast}
        registrationClosed={registrationClosed}
        matchFull={matchFull && !canManageAsCaptain}
        canEditRegistration={canEditRegistration}
        canRegisterNew={canRegisterNew}
      />

      {registrations.length > 0 && (
        <div className="tet-card p-4">
          <h2 className="tet-section-title text-sm mb-1">
            {match.maxPlayers != null
              ? t("matches.registeredWithCap", {
                  count: totalHeadcount,
                  max: match.maxPlayers,
                  slots:
                    slotsLeft === 0
                      ? t("matches.matchFull")
                      : t("matches.slotsLeft", { count: slotsLeft ?? 0 }),
                })
              : `Registered (${totalHeadcount} player${totalHeadcount !== 1 ? "s" : ""})`}
          </h2>
          <div className="divide-y divide-amber-100/60 dark:divide-gray-800">
            {registrations.map((reg) => (
              <RegistrationRow
                key={reg.id}
                registration={reg}
                matchId={match.id}
                canEditRegistration={canEditRegistration}
                canAddGuest={canRegisterNew}
                onUpdated={handleRegistrationUpdated}
              />
            ))}
          </div>
        </div>
      )}

      {isPast && canManageAsCaptain && (
        <SettleForm
          match={match}
          registrations={registrations}
          members={allMembers}
          currencyCode={currencyCode}
          shuttlecockFeePerHour={shuttlecockFeePerHour}
        />
      )}
    </div>
  );
}

export default function MatchDetailClient(props: MatchDetailClientProps) {
  return (
    <Suspense fallback={<MatchDetailSkeleton />}>
      <MatchDetailClientInner {...props} />
    </Suspense>
  );
}
