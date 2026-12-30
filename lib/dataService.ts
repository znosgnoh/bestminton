// Client-side only. Routes data operations to the real API or local IndexedDB.
import { allowsIndexedDbFallback } from "./dbConfig";
import { withAdminPin, adminPinHeaders } from "./adminPinClient";
import { withMemberPin, memberPinHeaders } from "./memberPinClient";
import * as localDb from "./localDb";
import type {
  MemberDTO,
  MatchDTO,
  RegistrationDTO,
  ChallengeDTO,
  LeaderboardEntryDTO,
  CreateChallengeRequest,
  CreateBulkChallengesRequest,
  CreateBulkChallengesResponse,
  UpdateChallengeRequest,
  ChallengeSide,
  DrinkSettleTransactionDTO,
  MemberDebtsResponse,
  MemberProfileDTO,
  OjPoolSnapshotDTO,
  SettleOjRequest,
  SettleOjResult,
  ResetEloResult,
  LedgerSnapshotDTO,
  MarkLedgerPaidResult,
  RecordMatchLedgerResponse,
  ImportOpeningBalancesResponse,
  SyncMemberEmailsResponse,
  SettlementDetails,
} from "./types";

type StorageMode = "api" | "local";

let _mode: StorageMode | null = null;
let _modePromise: Promise<StorageMode> | null = null;

async function detectMode(): Promise<StorageMode> {
  if (typeof window === "undefined") return "api";
  if (!allowsIndexedDbFallback()) return "api";
  try {
    const res = await fetch("/api/health");
    const data = (await res.json()) as { db: boolean };
    return data.db ? "api" : "local";
  } catch {
    return "local";
  }
}

export function getStorageMode(): Promise<StorageMode> {
  if (typeof window !== "undefined" && !allowsIndexedDbFallback()) {
    return Promise.resolve("api");
  }
  if (_mode) return Promise.resolve(_mode);
  if (!_modePromise) {
    _modePromise = detectMode().then((m) => {
      _mode = m;
      return m;
    });
  }
  return _modePromise;
}

async function via<T>(apiCall: () => Promise<T>, localCall: () => Promise<T>): Promise<T> {
  return (await getStorageMode()) === "api" ? apiCall() : localCall();
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const method = init?.method?.toUpperCase() ?? "GET";
  const res = await fetch(url, {
    ...init,
    // Always bypass HTTP/CDN caches for live session data (PTR + mutations).
    ...(method === "GET" ? { cache: "no-store" } : {}),
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
  return data;
}

const JSON_HEADERS = { "Content-Type": "application/json" };

function jsonHeaders(): Record<string, string> {
  return { ...JSON_HEADERS, ...adminPinHeaders() };
}

// ---- Members ----

export function getMembers(): Promise<MemberDTO[]> {
  return via(
    () => apiFetch<MemberDTO[]>("/api/members"),
    () => localDb.getMembers()
  );
}

export function createMember(data: {
  name: string;
  email?: string | null;
  avatarUrl?: string | null;
  splitwiseId?: number | null;
  paynowMobile?: string | null;
}): Promise<MemberDTO> {
  return via(
    () =>
      apiFetch<MemberDTO>("/api/members", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(withAdminPin(data)),
      }),
    () => localDb.createMember(data)
  );
}

export function updateMember(
  id: number,
  data: {
    name?: string;
    email?: string | null;
    avatarUrl?: string | null;
    splitwiseId?: number | null;
    eloRating?: number;
    totalMatches?: number;
    totalWins?: number;
    emailNotificationsEnabled?: boolean;
    isActive?: boolean;
    paynowMobile?: string | null;
    pin?: string;
  }
): Promise<MemberDTO> {
  return via(
    () =>
      apiFetch<MemberDTO>(`/api/members/${id}`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(withAdminPin(data)),
      }),
    () => localDb.updateMember(id, data)
  );
}

export async function deleteMember(id: number): Promise<void> {
  await via(
    async () => {
      await apiFetch<unknown>(`/api/members/${id}`, {
        method: "DELETE",
        headers: JSON_HEADERS,
        body: JSON.stringify(withAdminPin({})),
      });
    },
    () => localDb.deleteMember(id)
  );
}

// ---- Matches ----

export function getMatches(): Promise<MatchDTO[]> {
  return via(
    () => apiFetch<MatchDTO[]>("/api/matches"),
    () => localDb.getMatches()
  );
}

export function getMatch(id: number): Promise<MatchDTO | null> {
  return via(
    () => apiFetch<MatchDTO>(`/api/matches/${id}`),
    () => localDb.getMatch(id)
  );
}

export function createMatches(data: {
  title: string;
  venue: string;
  scheduledAt: string;
  isRecurring: boolean;
  isTournament?: boolean;
  notifyMembers?: boolean;
  registrationClosesAt?: string | null;
  maxPlayers?: number | null;
}): Promise<MatchDTO[]> {
  return via(
    () =>
      apiFetch<MatchDTO[]>("/api/matches", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(withAdminPin(data)),
      }),
    () => localDb.createMatches(data)
  );
}

export function updateMatchInfo(
  id: number,
  data: {
    title?: string;
    venue?: string;
    scheduledAt?: string;
    youtubeUrl?: string | null;
    isTournament?: boolean;
    registrationClosesAt?: string | null;
    maxPlayers?: number | null;
  }
): Promise<MatchDTO> {
  return via(
    () =>
      apiFetch<MatchDTO>(`/api/matches/${id}`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(withAdminPin(data)),
      }),
    () => localDb.updateMatch(id, data)
  );
}

export function saveMatchYoutubeUrl(id: number, youtubeUrl: string | null): Promise<MatchDTO> {
  return via(
    () =>
      apiFetch<MatchDTO>(`/api/matches/${id}`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(withAdminPin({ youtubeUrl })),
      }),
    () => localDb.updateMatch(id, { youtubeUrl })
  );
}

export function saveMatchSettlement(
  id: number,
  data: {
    totalCost: number;
    hours: number;
    paidByMemberId: number;
    shuttlecockRecipientMemberId: number | null;
    settlementDetails: SettlementDetails;
  }
): Promise<MatchDTO> {
  return via(
    () =>
      apiFetch<MatchDTO>(`/api/matches/${id}`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(withAdminPin(data)),
      }),
    () => localDb.updateMatch(id, data)
  );
}

export function cancelMatch(id: number): Promise<MatchDTO> {
  return via(
    () =>
      apiFetch<MatchDTO>(`/api/matches/${id}/cancel`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(withAdminPin({})),
      }),
    () => localDb.cancelMatch(id)
  );
}

export function restoreMatch(id: number): Promise<MatchDTO> {
  return via(
    () =>
      apiFetch<MatchDTO>(`/api/matches/${id}/restore`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(withAdminPin({})),
      }),
    () => localDb.restoreMatch(id)
  );
}

export async function deleteMatch(id: number, confirmSynced: boolean): Promise<void> {
  await via(
    async () => {
      await apiFetch<unknown>(`/api/matches/${id}`, {
        method: "DELETE",
        headers: JSON_HEADERS,
        body: JSON.stringify(withAdminPin({ confirmSynced })),
      });
    },
    () => localDb.deleteMatch(id)
  );
}

// ---- Registrations ----

export function registerMember(matchId: number, memberId: number): Promise<RegistrationDTO> {
  return via(
    () =>
      apiFetch<RegistrationDTO>(`/api/matches/${matchId}/register`, {
        method: "POST",
        headers: jsonHeaders(),
        body: JSON.stringify(withAdminPin({ memberId })),
      }),
    () => localDb.registerMember(matchId, memberId)
  );
}

export async function unregisterMember(matchId: number, memberId: number): Promise<void> {
  await via(
    async () => {
      await apiFetch<unknown>(`/api/matches/${matchId}/register`, {
        method: "DELETE",
        headers: jsonHeaders(),
        body: JSON.stringify(withAdminPin({ memberId })),
      });
    },
    () => localDb.unregisterMember(matchId, memberId)
  );
}

export function updateRegistration(
  matchId: number,
  memberId: number,
  data: { playedFull: boolean }
): Promise<RegistrationDTO> {
  return via(
    () =>
      apiFetch<RegistrationDTO>(`/api/matches/${matchId}/register`, {
        method: "PUT",
        headers: jsonHeaders(),
        body: JSON.stringify(withAdminPin({ memberId, ...data })),
      }),
    () => localDb.updateRegistration(matchId, memberId, data)
  );
}

// ---- Guests ----

export function addGuest(
  matchId: number,
  memberId: number,
  data: { label?: string | null; playedFull?: boolean }
): Promise<RegistrationDTO> {
  return via(
    () =>
      apiFetch<RegistrationDTO>(`/api/matches/${matchId}/guests`, {
        method: "POST",
        headers: jsonHeaders(),
        body: JSON.stringify(withAdminPin({ memberId, ...data })),
      }),
    () => localDb.addGuest(matchId, memberId, data)
  );
}

export function updateGuest(
  matchId: number,
  guestId: number,
  data: { playedFull: boolean }
): Promise<RegistrationDTO> {
  return via(
    () =>
      apiFetch<RegistrationDTO>(`/api/matches/${matchId}/guests/${guestId}`, {
        method: "PUT",
        headers: jsonHeaders(),
        body: JSON.stringify(withAdminPin(data)),
      }),
    () => localDb.updateGuest(guestId, data)
  );
}

export function removeGuest(matchId: number, guestId: number): Promise<RegistrationDTO> {
  return via(
    () =>
      apiFetch<RegistrationDTO>(`/api/matches/${matchId}/guests/${guestId}`, {
        method: "DELETE",
        headers: jsonHeaders(),
        body: JSON.stringify(withAdminPin({})),
      }),
    () => localDb.removeGuest(guestId)
  );
}

// ---- Challenges (API-only — no IndexedDB fallback) ----

function formatApiError(data: { error?: string; detail?: string }, status: number): string {
  const message = data.error ?? `HTTP ${status}`;
  return data.detail ? `${message} — ${data.detail}` : message;
}

async function challengeFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const method = init?.method?.toUpperCase() ?? "GET";
  const res = await fetch(url, {
    ...init,
    ...(method === "GET" ? { cache: "no-store" } : {}),
  });
  const data = (await res.json()) as T & { error?: string; detail?: string };
  if (!res.ok) throw new Error(formatApiError(data, res.status));
  return data;
}

/** `status` may be one value or comma-separated, e.g. `PENDING,ACTIVE`. */
export function getChallenges(status?: string): Promise<ChallengeDTO[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return challengeFetch<ChallengeDTO[]>(`/api/challenges${qs}`);
}

export function getChallenge(id: number): Promise<ChallengeDTO> {
  return challengeFetch<ChallengeDTO>(`/api/challenges/${id}`);
}

export function createChallenge(data: CreateChallengeRequest): Promise<ChallengeDTO> {
  return challengeFetch<ChallengeDTO>("/api/challenges", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
}

export function createBulkChallenges(
  data: CreateBulkChallengesRequest
): Promise<CreateBulkChallengesResponse> {
  return challengeFetch<CreateBulkChallengesResponse>("/api/challenges/bulk", {
    method: "POST",
    headers: { ...JSON_HEADERS, ...memberPinHeaders() },
    body: JSON.stringify(withMemberPin(data)),
  });
}

export function updateChallenge(
  challengeId: number,
  data: UpdateChallengeRequest
): Promise<ChallengeDTO> {
  return challengeFetch<ChallengeDTO>(`/api/challenges/${challengeId}`, {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify(data),
  });
}

export function upsertBet(
  challengeId: number,
  bettorId: number,
  side: ChallengeSide,
  counterpartyId: number
): Promise<ChallengeDTO> {
  return challengeFetch<ChallengeDTO>(`/api/challenges/${challengeId}/bets`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ bettorId, side, counterpartyId }),
  });
}

export function removeBet(challengeId: number, bettorId: number): Promise<ChallengeDTO> {
  return challengeFetch<ChallengeDTO>(`/api/challenges/${challengeId}/bets/${bettorId}`, {
    method: "DELETE",
  });
}

export function startChallenge(challengeId: number, pin?: string): Promise<ChallengeDTO> {
  return challengeFetch<ChallengeDTO>(`/api/challenges/${challengeId}/start`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(pin ? { pin } : {}),
  });
}

function normalizeConfirmedHandicapPoints(value: number): number {
  const parsed = Math.trunc(Number(value));
  // Client-side guard; server enforces the challenge's pointsToWin (15 or 21).
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 21) {
    throw new Error("Chấp điểm phải từ 0 đến điểm tới thắng của kèo.");
  }
  return parsed;
}

export function resolveChallenge(
  challengeId: number,
  winnerSide: ChallengeSide,
  confirmedHandicapPoints: number,
  confirmedScore: string,
  pin?: string
): Promise<ChallengeDTO> {
  const handicap = normalizeConfirmedHandicapPoints(confirmedHandicapPoints);
  const score = confirmedScore.trim();
  if (!score) {
    return Promise.reject(new Error("Vui lòng nhập tỷ số."));
  }

  return challengeFetch<ChallengeDTO>(`/api/challenges/${challengeId}/resolve`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      winnerSide,
      confirmedHandicapPoints: handicap,
      confirmedScore: score,
      ...(pin ? { pin } : {}),
    }),
  });
}

export function adminEditChallengeWinner(
  challengeId: number,
  winnerSide: ChallengeSide,
  pin?: string
): Promise<ChallengeDTO> {
  return challengeFetch<ChallengeDTO>(`/api/challenges/${challengeId}`, {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify({ winnerSide, ...(pin ? { pin } : {}) }),
  });
}

export async function adminDeleteChallenge(
  challengeId: number,
  options?: { confirmDebts?: boolean; pin?: string }
): Promise<{ success: boolean; debtCount: number }> {
  return challengeFetch<{ success: boolean; debtCount: number }>(`/api/challenges/${challengeId}`, {
    method: "DELETE",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      confirmDebts: options?.confirmDebts,
      ...(options?.pin ? { pin: options.pin } : {}),
    }),
  });
}

export function getLeaderboard(): Promise<LeaderboardEntryDTO[]> {
  return challengeFetch<LeaderboardEntryDTO[]>("/api/leaderboard");
}

export function verifyAdminPin(pin: string): Promise<{ ok: boolean }> {
  return challengeFetch<{ ok: boolean }>("/api/admin/verify-pin", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ pin }),
  });
}

export function getPinRequired(): Promise<{ pinRequired: boolean }> {
  return challengeFetch<{ pinRequired: boolean }>("/api/admin/verify-pin");
}

export function verifyMemberPin(pin: string): Promise<{ ok: boolean }> {
  return challengeFetch<{ ok: boolean }>("/api/member/verify-pin", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ pin }),
  });
}

export function getMemberPinRequired(): Promise<{ pinRequired: boolean }> {
  return challengeFetch<{ pinRequired: boolean }>("/api/member/verify-pin");
}

export function resetAllElo(pin?: string): Promise<ResetEloResult> {
  return challengeFetch<ResetEloResult>("/api/admin/reset-elo", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(pin ? { pin } : {}),
  });
}

// ---- Drink debts (API-only — no IndexedDB fallback) ----

export function getDebts(): Promise<OjPoolSnapshotDTO> {
  return challengeFetch<OjPoolSnapshotDTO>("/api/debts");
}

export function getMemberDebts(memberId: number): Promise<MemberDebtsResponse> {
  return challengeFetch<MemberDebtsResponse>(`/api/members/${memberId}/debts`);
}

export function getMemberProfile(memberId: number): Promise<MemberProfileDTO> {
  return challengeFetch<MemberProfileDTO>(`/api/members/${memberId}`);
}

export function settleDebt(data: SettleOjRequest): Promise<SettleOjResult> {
  return challengeFetch<SettleOjResult>("/api/debts/settle", {
    method: "POST",
    headers: { ...JSON_HEADERS, ...memberPinHeaders() },
    body: JSON.stringify(withMemberPin(data)),
  });
}

export function rollbackDrinkSettle(
  id: number,
  pin?: string
): Promise<DrinkSettleTransactionDTO> {
  return challengeFetch<DrinkSettleTransactionDTO>(
    `/api/debts/transactions/${id}/rollback`,
    {
      method: "POST",
      headers: { ...JSON_HEADERS, ...adminPinHeaders() },
      body: JSON.stringify(withAdminPin({ pin })),
    }
  );
}

// ---- Court-money ledger (API-only — no IndexedDB fallback) ----

export function getLedger(): Promise<LedgerSnapshotDTO> {
  return challengeFetch<LedgerSnapshotDTO>("/api/ledger");
}

export function recordMatchLedger(matchId: number): Promise<RecordMatchLedgerResponse> {
  return challengeFetch<RecordMatchLedgerResponse>("/api/ledger/record", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify(withAdminPin({ matchId })),
  });
}

export function importOpeningBalances(): Promise<ImportOpeningBalancesResponse> {
  return challengeFetch<ImportOpeningBalancesResponse>("/api/ledger/import", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify(withAdminPin({})),
  });
}

export function syncMemberEmailsFromSplitwise(): Promise<SyncMemberEmailsResponse> {
  return challengeFetch<SyncMemberEmailsResponse>("/api/splitwise/sync-emails", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify(withAdminPin({})),
  });
}

export function markLedgerPaid(
  debtorId: number,
  creditorId: number,
  amount: number
): Promise<LedgerSnapshotDTO> {
  return challengeFetch<MarkLedgerPaidResult>("/api/ledger/settle", {
    method: "POST",
    headers: { ...JSON_HEADERS, ...memberPinHeaders() },
    body: JSON.stringify(withMemberPin({ debtorId, creditorId, amount })),
  }).then((result) => result.snapshot);
}

export function updateMemberEmailPreferences(
  id: number,
  emailNotificationsEnabled: boolean
): Promise<MemberDTO> {
  return via(
    () =>
      apiFetch<MemberDTO>(`/api/members/${id}/email-preferences`, {
        method: "PATCH",
        headers: { ...JSON_HEADERS, ...memberPinHeaders() },
        body: JSON.stringify(withMemberPin({ emailNotificationsEnabled })),
      }),
    () => localDb.updateMemberEmailPreferences(id, emailNotificationsEnabled)
  );
}

export function rollbackLedgerExpense(expenseId: number): Promise<LedgerSnapshotDTO> {
  return challengeFetch<LedgerSnapshotDTO>(`/api/ledger/expenses/${expenseId}`, {
    method: "DELETE",
    headers: jsonHeaders(),
    body: JSON.stringify(withAdminPin({})),
  });
}

export function resetLedgerExpensePaid(expenseId: number): Promise<LedgerSnapshotDTO> {
  return challengeFetch<LedgerSnapshotDTO>(`/api/ledger/expenses/${expenseId}/reset-paid`, {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify(withAdminPin({})),
  });
}
