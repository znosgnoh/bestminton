"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Trash2, Loader2, MapPin, Users, RefreshCw, CheckCircle, ClipboardList, Copy, Ban, RotateCcw } from "lucide-react";
import { isMatchCancelled } from "@/lib/matchCancelled";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ErrorBanner from "@/components/ui/ErrorBanner";
import TournamentBadge from "@/components/matches/TournamentBadge";
import MatchForm from "./MatchForm";
import { useI18n } from "@/contexts/LocaleContext";
import * as dataService from "@/lib/dataService";
import { bookingRemittances, parseSettlementDetails, resolveFeeSplit } from "@/lib/settlement";
import { shouldCreateShuttlecockRemittance } from "@/lib/shuttlecock";
import { formatAmount, getCurrencySymbol } from "@/lib/currency";
import { formatLocal } from "@/lib/datetime";
import { matchHeadcount, slotsRemaining } from "@/lib/matchCapacity";
import type { MatchDTO } from "@/lib/types";

interface MatchManageRowProps {
  match: MatchDTO;
  shuttlecockFeePerHour: number;
  onUpdated: (m: MatchDTO) => void;
  onDeleted: (id: number) => void;
  onClone: (m: MatchDTO) => void;
}

function formatDate(iso: string): string {
  return formatLocal(iso, "en", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function MatchManageRow({
  match,
  shuttlecockFeePerHour,
  onUpdated,
  onDeleted,
  onClone,
}: MatchManageRowProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"view" | "editing" | "deleting" | "cancelling" | "restoring">(
    "view"
  );
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const cancelled = isMatchCancelled(match);
  const settleHref = `/matches/${match.id}?manage=1`;
  const curSym = getCurrencySymbol();

  const paidByName =
    match.registrations.find((r) => r.memberId === match.paidByMemberId)?.member.name ?? null;
  const shuttlecockRecipientName =
    match.registrations.find((r) => r.memberId === match.shuttlecockRecipientMemberId)?.member
      .name ?? null;

  const feeSplit = resolveFeeSplit(match, shuttlecockFeePerHour);

  const showRemittance =
    feeSplit &&
    shouldCreateShuttlecockRemittance({
      title: match.title,
      shuttlecockFee: feeSplit.shuttlecockFee,
      paidByMemberId: match.paidByMemberId,
      shuttlecockRecipientMemberId: match.shuttlecockRecipientMemberId,
    });
  const details = parseSettlementDetails(match.settlementDetails);
  const courtRemits = details ? bookingRemittances(details, match.paidByMemberId) : [];

  async function handleDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await dataService.deleteMatch(match.id, match.synced);
      onDeleted(match.id);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete.");
      setMode("view");
    } finally {
      setDeleting(false);
    }
  }

  async function handleCancel() {
    setActing(true);
    setActionError(null);
    try {
      const updated = await dataService.cancelMatch(match.id);
      onUpdated(updated);
      setMode("view");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to cancel.");
      setMode("view");
    } finally {
      setActing(false);
    }
  }

  async function handleRestore() {
    setActing(true);
    setActionError(null);
    try {
      const updated = await dataService.restoreMatch(match.id);
      onUpdated(updated);
      setMode("view");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to restore.");
      setMode("view");
    } finally {
      setActing(false);
    }
  }

  if (mode === "editing") {
    return (
      <div className="tet-panel">
        <MatchForm
          initial={match}
          onSaved={([updated]) => {
            onUpdated(updated);
            setMode("view");
          }}
          onCancel={() => setMode("view")}
        />
      </div>
    );
  }

  const headcount = matchHeadcount(match.registrations);
  const left = slotsRemaining(match.maxPlayers, headcount);
  const isPast = new Date(match.scheduledAt) < new Date();
  const countLabel =
    left == null
      ? `${headcount} ${headcount === 1 ? "player" : "players"}`
      : left === 0
        ? t("matches.matchFull")
        : `${t("matches.slotsLeft", { count: left })} · ${headcount}/${match.maxPlayers}`;

  return (
    <>
      <div className={`${match.isTournament ? "tournament-card" : "tet-card"} p-4`}>
        {match.isTournament && (
          <span
            className="tournament-ember pointer-events-none absolute -top-8 right-2 h-24 w-28 rounded-full bg-orange-400/25 blur-3xl"
            aria-hidden
          />
        )}
        <div className="relative flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-semibold text-gray-900 dark:text-gray-100 truncate">{match.title}</p>
              {match.isTournament && <TournamentBadge />}
              {match.isRecurring && (
                <span className="tet-badge-gold shrink-0">
                  <RefreshCw size={10} />
                  Weekly
                </span>
              )}
              {cancelled && (
                <span className="tet-badge-cancelled shrink-0">{t("common.cancelledBadge")}</span>
              )}
              {match.synced && (
                <span className="tet-badge-synced shrink-0">
                  <CheckCircle size={10} />
                  Recorded
                </span>
              )}
            </div>
            <p className="mt-1 flex items-center gap-1 text-xs text-gray-600 dark:text-gray-400">
              <MapPin size={11} className="text-amber-600 dark:text-amber-400" />
              {match.venue}
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-500">{formatDate(match.scheduledAt)}</p>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500 dark:text-gray-500">
              <Users size={11} />
              {countLabel}
            </p>
            {feeSplit && paidByName && (
              <div className="mt-1.5 space-y-0.5 text-xs text-gray-600 dark:text-gray-400">
                <p>
                  Paid by {paidByName}
                  {" · "}
                  Court {curSym}{formatAmount(feeSplit.courtFee)}
                  {" · "}
                  Shuttlecock {curSym}{formatAmount(feeSplit.shuttlecockFee)}
                </p>
                {showRemittance && shuttlecockRecipientName && (
                  <p className="font-medium text-emerald-700 dark:text-amber-400">
                    {paidByName} → {shuttlecockRecipientName} shuttlecock{" "}
                    {curSym}{formatAmount(feeSplit.shuttlecockFee)}
                  </p>
                )}
                {courtRemits.map((row) => {
                  const bookerName =
                    match.registrations.find((r) => r.memberId === row.memberId)?.member.name ??
                    `#${row.memberId}`;
                  return (
                    <p
                      key={row.memberId}
                      className="font-medium text-emerald-700 dark:text-amber-400"
                    >
                      {paidByName} → {bookerName} court {curSym}{formatAmount(row.amount)}
                    </p>
                  );
                })}
              </div>
            )}
          </div>
          <div className="flex gap-1 shrink-0">
            {isPast && (
              <Link
                href={settleHref}
                className="tet-btn-icon hover:bg-emerald-50 dark:hover:bg-emerald-950 hover:text-emerald-600 dark:hover:text-amber-400"
                title="Settle match"
              >
                <ClipboardList size={16} />
              </Link>
            )}
            <button
              type="button"
              onClick={() => onClone(match)}
              className="tet-btn-icon"
              title={t("management.clone")}
            >
              <Copy size={16} />
            </button>
            {!isPast && !cancelled && (
              <button
                type="button"
                onClick={() => setMode("cancelling")}
                disabled={acting}
                className="tet-btn-icon-danger"
                title={t("management.cancelMatch")}
              >
                {acting && mode === "cancelling" ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Ban size={16} />
                )}
              </button>
            )}
            {!isPast && cancelled && (
              <button
                type="button"
                onClick={() => setMode("restoring")}
                disabled={acting}
                className="tet-btn-ghost px-2 py-1.5 text-xs"
                title={t("management.restoreMatch")}
              >
                {acting && mode === "restoring" ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <RotateCcw size={14} />
                )}
                {t("management.restoreMatch")}
              </button>
            )}
            <button onClick={() => setMode("editing")} className="tet-btn-icon">
              <Pencil size={16} />
            </button>
            <button
              onClick={() => setMode("deleting")}
              disabled={deleting}
              className="tet-btn-icon-danger"
            >
              {deleting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Trash2 size={16} />
              )}
            </button>
          </div>
        </div>
      </div>

      {deleteError && (
        <ErrorBanner message={deleteError} onRetry={() => setDeleteError(null)} />
      )}
      {actionError && (
        <ErrorBanner message={actionError} onRetry={() => setActionError(null)} />
      )}

      <ConfirmDialog
        open={mode === "cancelling"}
        title={t("management.cancelMatchTitle")}
        message={t("management.cancelMatchMessage")}
        confirmLabel={t("management.cancelMatchConfirm")}
        cancelLabel={t("management.keepMatch")}
        onConfirm={handleCancel}
        onCancel={() => setMode("view")}
      />

      <ConfirmDialog
        open={mode === "restoring"}
        title={t("management.restoreMatchTitle")}
        message={t("management.restoreMatchMessage")}
        confirmLabel={t("management.restoreMatchConfirm")}
        danger={false}
        onConfirm={handleRestore}
        onCancel={() => setMode("view")}
      />

      <ConfirmDialog
        open={mode === "deleting"}
        title="Delete Match"
        message={
          match.synced
            ? `"${match.title}" has been recorded to the ledger. Deleting it will only remove it locally. Continue?`
            : `Delete "${match.title}"? Registered players will also be removed.`
        }
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setMode("view")}
      />
    </>
  );
}
