// IndexedDB-backed data store — browser only.
// Returns the same DTO shapes as the API routes so components work identically.
import {
  idbGetAll,
  idbGetById,
  idbGetByIndex,
  idbAdd,
  idbPut,
  idbDelete,
} from "./idb";
import { getSingaporeWeekday } from "./datetime";
import { DEFAULT_ELO } from "./elo";
import type { MemberDTO, MatchDTO, RegistrationDTO, GuestDTO, SettlementDetails } from "./types";

// ---- Raw storage shapes (no relations) ----

interface RawMember {
  id: number;
  name: string;
  email?: string | null;
  avatarUrl: string | null;
  splitwiseId: number | null;
  eloRating?: number;
  totalMatches?: number;
  totalWins?: number;
  singlesWinStreak?: number;
  singlesLoseStreak?: number;
  emailNotificationsEnabled?: boolean;
  isActive?: boolean;
  paynowMobile?: string | null;
  debtSummary?: { totalOwed: number; totalOwing: number; netCam: number };
  createdAt: string;
}

function toMemberDTO(m: RawMember): MemberDTO {
  return {
    id: m.id,
    name: m.name,
    email: m.email ?? null,
    avatarUrl: m.avatarUrl,
    splitwiseId: m.splitwiseId,
    eloRating: m.eloRating ?? DEFAULT_ELO,
    totalMatches: m.totalMatches ?? 0,
    totalWins: m.totalWins ?? 0,
    singlesWinStreak: m.singlesWinStreak ?? 0,
    singlesLoseStreak: m.singlesLoseStreak ?? 0,
    emailNotificationsEnabled: m.emailNotificationsEnabled ?? true,
    isActive: m.isActive !== false,
    paynowMobile: m.paynowMobile ?? null,
    debtSummary: m.debtSummary ?? { totalOwed: 0, totalOwing: 0, netCam: 0 },
  };
}

interface RawMatch {
  id: number;
  title: string;
  venue: string;
  scheduledAt: string;
  hours: number | null;
  totalCost: number | null;
  paidByMemberId: number | null;
  shuttlecockRecipientMemberId: number | null;
  isRecurring: boolean;
  isTournament?: boolean;
  recurDayOfWeek: number | null;
  synced: boolean;
  shuttlecockRemitted?: boolean;
  youtubeUrl?: string | null;
  registrationClosesAt?: string | null;
  maxPlayers?: number | null;
  settlementDetails?: SettlementDetails | null;
  cancelledAt?: string | null;
  createdAt: string;
}

interface RawRegistration {
  id: number;
  matchId: number;
  memberId: number;
  joinedAt: string;
  playedFull: boolean;
}

interface RawGuest {
  id: number;
  label: string | null;
  registrationId: number;
  playedFull: boolean;
}

// ---- Join helpers ----

async function buildRegistrationDTO(reg: RawRegistration): Promise<RegistrationDTO> {
  const member = await idbGetById<RawMember>("members", reg.memberId);
  const rawGuests = await idbGetByIndex<RawGuest>("guests", "registrationId", reg.id);
  return {
    id: reg.id,
    matchId: reg.matchId,
    memberId: reg.memberId,
    joinedAt: reg.joinedAt,
    playedFull: reg.playedFull,
    member: member ? toMemberDTO(member) : toMemberDTO({
      id: reg.memberId,
      name: "Unknown",
      email: null,
      avatarUrl: null,
      splitwiseId: null,
      createdAt: new Date().toISOString(),
    }),
    guests: rawGuests.map((g): GuestDTO => ({ id: g.id, label: g.label, playedFull: g.playedFull })),
  };
}

async function buildMatchDTO(match: RawMatch): Promise<MatchDTO> {
  const rawRegs = await idbGetByIndex<RawRegistration>("registrations", "matchId", match.id);
  const regDTOs = await Promise.all(rawRegs.map(buildRegistrationDTO));
  regDTOs.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
  return {
    id: match.id,
    title: match.title,
    venue: match.venue,
    scheduledAt: match.scheduledAt,
    hours: match.hours,
    totalCost: match.totalCost,
    paidByMemberId: match.paidByMemberId,
    shuttlecockRecipientMemberId: match.shuttlecockRecipientMemberId ?? null,
    isRecurring: match.isRecurring,
    isTournament: match.isTournament ?? false,
    recurDayOfWeek: match.recurDayOfWeek,
    synced: match.synced,
    shuttlecockRemitted: match.shuttlecockRemitted ?? false,
    youtubeUrl: match.youtubeUrl ?? null,
    registrationClosesAt: match.registrationClosesAt ?? null,
    maxPlayers: match.maxPlayers ?? null,
    settlementDetails: match.settlementDetails ?? null,
    cancelledAt: match.cancelledAt ?? null,
    registrations: regDTOs,
  };
}

// ---- Members ----

export async function getMembers(): Promise<MemberDTO[]> {
  const raw = await idbGetAll<RawMember>("members");
  return raw.map(toMemberDTO).sort((a, b) => a.name.localeCompare(b.name));
}

export async function createMember(data: {
  name: string;
  email?: string | null;
  avatarUrl?: string | null;
  splitwiseId?: number | null;
  paynowMobile?: string | null;
}): Promise<MemberDTO> {
  const id = await idbAdd("members", {
    name: data.name,
    email: data.email ?? null,
    avatarUrl: data.avatarUrl ?? null,
    splitwiseId: data.splitwiseId ?? null,
    paynowMobile: data.paynowMobile ?? null,
    isActive: true,
    createdAt: new Date().toISOString(),
  });
  return toMemberDTO({
    id,
    name: data.name,
    email: data.email ?? null,
    avatarUrl: data.avatarUrl ?? null,
    splitwiseId: data.splitwiseId ?? null,
    paynowMobile: data.paynowMobile ?? null,
    isActive: true,
    createdAt: new Date().toISOString(),
  });
}

export async function updateMember(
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
  const existing = await idbGetById<RawMember>("members", id);
  if (!existing) throw new Error("Member not found.");
  const name = data.name !== undefined ? data.name : existing.name;
  await idbPut("members", {
    ...existing,
    name,
    ...(data.email !== undefined && { email: data.email }),
    ...(data.avatarUrl !== undefined && { avatarUrl: data.avatarUrl ?? null }),
    ...(data.splitwiseId !== undefined && { splitwiseId: data.splitwiseId ?? null }),
    ...(data.eloRating !== undefined && { eloRating: data.eloRating }),
    ...(data.totalMatches !== undefined && { totalMatches: data.totalMatches }),
    ...(data.totalWins !== undefined && { totalWins: data.totalWins }),
    ...(data.emailNotificationsEnabled !== undefined && {
      emailNotificationsEnabled: data.emailNotificationsEnabled,
    }),
    ...(data.isActive !== undefined && { isActive: data.isActive }),
    ...(data.paynowMobile !== undefined && { paynowMobile: data.paynowMobile }),
  });
  return toMemberDTO({
    id,
    name,
    email: data.email !== undefined ? data.email : (existing.email ?? null),
    avatarUrl: data.avatarUrl !== undefined ? data.avatarUrl ?? null : existing.avatarUrl,
    splitwiseId:
      data.splitwiseId !== undefined ? data.splitwiseId ?? null : existing.splitwiseId,
    eloRating: data.eloRating ?? existing.eloRating,
    totalMatches: data.totalMatches ?? existing.totalMatches,
    totalWins: data.totalWins ?? existing.totalWins,
    singlesWinStreak: existing.singlesWinStreak,
    singlesLoseStreak: existing.singlesLoseStreak,
    emailNotificationsEnabled:
      data.emailNotificationsEnabled ?? existing.emailNotificationsEnabled ?? true,
    isActive: data.isActive !== undefined ? data.isActive : existing.isActive !== false,
    paynowMobile:
      data.paynowMobile !== undefined ? data.paynowMobile : (existing.paynowMobile ?? null),
    createdAt: existing.createdAt ?? new Date().toISOString(),
  });
}

export async function updateMemberEmailPreferences(
  id: number,
  emailNotificationsEnabled: boolean
): Promise<MemberDTO> {
  const existing = await idbGetById<RawMember>("members", id);
  if (!existing) throw new Error("Member not found.");
  await idbPut("members", { ...existing, emailNotificationsEnabled });
  return toMemberDTO({ ...existing, emailNotificationsEnabled });
}

export async function deleteMember(id: number): Promise<void> {
  await idbDelete("members", id);
}

// ---- Matches ----

export async function getMatches(): Promise<MatchDTO[]> {
  const raw = await idbGetAll<RawMatch>("matches");
  const dtos = await Promise.all(raw.map(buildMatchDTO));
  return dtos.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
}

export async function getMatch(id: number): Promise<MatchDTO | null> {
  const raw = await idbGetById<RawMatch>("matches", id);
  if (!raw) return null;
  return buildMatchDTO(raw);
}

export async function createMatches(data: {
  title: string;
  venue: string;
  scheduledAt: string;
  isRecurring: boolean;
  isTournament?: boolean;
  notifyMembers?: boolean;
  registrationClosesAt?: string | null;
  maxPlayers?: number | null;
}): Promise<MatchDTO[]> {
  const base = new Date(data.scheduledAt);
  const dayOfWeek = getSingaporeWeekday(base);
  const closesBase =
    data.registrationClosesAt != null && data.registrationClosesAt !== ""
      ? new Date(data.registrationClosesAt)
      : null;
  const maxPlayers = data.maxPlayers ?? null;
  const offsets = data.isRecurring ? [0, 7, 14, 21] : [0];
  const results: MatchDTO[] = [];
  for (const days of offsets) {
    const d = new Date(base.getTime() + days * 86400000);
    const raw: Omit<RawMatch, "id"> = {
      title: data.title,
      venue: data.venue,
      scheduledAt: d.toISOString(),
      hours: null,
      totalCost: null,
      paidByMemberId: null,
      shuttlecockRecipientMemberId: null,
      isRecurring: data.isRecurring,
      isTournament: data.isTournament ?? false,
      recurDayOfWeek: data.isRecurring ? dayOfWeek : null,
      synced: false,
      shuttlecockRemitted: false,
      registrationClosesAt:
        closesBase != null
          ? new Date(closesBase.getTime() + days * 86400000).toISOString()
          : null,
      maxPlayers,
      settlementDetails: null,
      cancelledAt: null,
      createdAt: new Date().toISOString(),
    };
    const id = await idbAdd("matches", raw);
    results.push(await buildMatchDTO({ ...raw, id }));
  }
  return results;
}

export async function updateMatch(
  id: number,
  data: {
    title?: string;
    venue?: string;
    scheduledAt?: string;
    hours?: number | null;
    totalCost?: number | null;
    paidByMemberId?: number | null;
    shuttlecockRecipientMemberId?: number | null;
    youtubeUrl?: string | null;
    isTournament?: boolean;
    registrationClosesAt?: string | null;
    maxPlayers?: number | null;
    settlementDetails?: SettlementDetails | null;
    cancelledAt?: string | null;
  }
): Promise<MatchDTO> {
  const existing = await idbGetById<RawMatch>("matches", id);
  if (!existing) throw new Error("Match not found.");
  const updated = { ...existing, ...data };
  await idbPut("matches", updated);
  return buildMatchDTO(updated);
}

export async function cancelMatch(id: number): Promise<MatchDTO> {
  const existing = await idbGetById<RawMatch>("matches", id);
  if (!existing) throw new Error("Match not found.");
  if (new Date(existing.scheduledAt).getTime() < Date.now()) {
    throw new Error("Past matches cannot be cancelled.");
  }
  if (existing.cancelledAt) return buildMatchDTO(existing);
  const updated = { ...existing, cancelledAt: new Date().toISOString() };
  await idbPut("matches", updated);
  return buildMatchDTO(updated);
}

export async function restoreMatch(id: number): Promise<MatchDTO> {
  const existing = await idbGetById<RawMatch>("matches", id);
  if (!existing) throw new Error("Match not found.");
  if (new Date(existing.scheduledAt).getTime() < Date.now()) {
    throw new Error("Past matches cannot be restored.");
  }
  const updated = { ...existing, cancelledAt: null };
  await idbPut("matches", updated);
  return buildMatchDTO(updated);
}

export async function deleteMatch(id: number): Promise<void> {
  const regs = await idbGetByIndex<RawRegistration>("registrations", "matchId", id);
  for (const reg of regs) {
    const guests = await idbGetByIndex<RawGuest>("guests", "registrationId", reg.id);
    for (const g of guests) await idbDelete("guests", g.id);
    await idbDelete("registrations", reg.id);
  }
  await idbDelete("matches", id);
}

// ---- Registrations ----

export async function registerMember(matchId: number, memberId: number): Promise<RegistrationDTO> {
  const member = await idbGetById<RawMember>("members", memberId);
  if (!member) throw new Error("Member not found.");
  if (member.isActive === false) {
    throw new Error("This member is deactivated and cannot register.");
  }
  const existingRegs = await idbGetByIndex<RawRegistration>("registrations", "matchId", matchId);
  const matchForReg = await idbGetById<RawMatch>("matches", matchId);
  if (matchForReg?.cancelledAt) {
    throw new Error("This match has been cancelled.");
  }
  if (!existingRegs.some((r) => r.memberId === memberId)) {
    const match = matchForReg;
    if (match?.maxPlayers != null) {
      const occupied = (
        await Promise.all(
          existingRegs.map(async (r) => {
            const guests = await idbGetByIndex<RawGuest>("guests", "registrationId", r.id);
            return 1 + guests.length;
          })
        )
      ).reduce((a, b) => a + b, 0);
      if (occupied >= match.maxPlayers) {
        throw new Error("Match is full.");
      }
    }
  }
  const raw: Omit<RawRegistration, "id"> = {
    matchId,
    memberId,
    joinedAt: new Date().toISOString(),
    playedFull: true,
  };
  const id = await idbAdd("registrations", raw);
  return buildRegistrationDTO({ ...raw, id });
}

export async function unregisterMember(matchId: number, memberId: number): Promise<void> {
  const regs = await idbGetByIndex<RawRegistration>("registrations", "matchId", matchId);
  const reg = regs.find((r) => r.memberId === memberId);
  if (!reg) return;
  const guests = await idbGetByIndex<RawGuest>("guests", "registrationId", reg.id);
  for (const g of guests) await idbDelete("guests", g.id);
  await idbDelete("registrations", reg.id);
}

export async function updateRegistration(
  matchId: number,
  memberId: number,
  data: { playedFull: boolean }
): Promise<RegistrationDTO> {
  const regs = await idbGetByIndex<RawRegistration>("registrations", "matchId", matchId);
  const reg = regs.find((r) => r.memberId === memberId);
  if (!reg) throw new Error("Registration not found.");
  const updated = { ...reg, ...data };
  await idbPut("registrations", updated);
  return buildRegistrationDTO(updated);
}

// ---- Guests ----

export async function addGuest(
  matchId: number,
  memberId: number,
  data: { label?: string | null; playedFull?: boolean }
): Promise<RegistrationDTO> {
  const regs = await idbGetByIndex<RawRegistration>("registrations", "matchId", matchId);
  const reg = regs.find((r) => r.memberId === memberId);
  if (!reg) throw new Error("Registration not found.");
  const match = await idbGetById<RawMatch>("matches", matchId);
  if (match?.cancelledAt) {
    throw new Error("This match has been cancelled.");
  }
  if (match?.maxPlayers != null) {
    const occupied = (
      await Promise.all(
        regs.map(async (r) => {
          const guests = await idbGetByIndex<RawGuest>("guests", "registrationId", r.id);
          return 1 + guests.length;
        })
      )
    ).reduce((a, b) => a + b, 0);
    if (occupied >= match.maxPlayers) {
      throw new Error("Match is full.");
    }
  }
  await idbAdd("guests", {
    registrationId: reg.id,
    label: data.label?.trim() || null,
    playedFull: data.playedFull ?? true,
  });
  return buildRegistrationDTO(reg);
}

export async function updateGuest(
  guestId: number,
  data: { playedFull: boolean }
): Promise<RegistrationDTO> {
  const guest = await idbGetById<RawGuest>("guests", guestId);
  if (!guest) throw new Error("Guest not found.");
  await idbPut("guests", { ...guest, ...data });
  const reg = await idbGetById<RawRegistration>("registrations", guest.registrationId);
  if (!reg) throw new Error("Registration not found.");
  return buildRegistrationDTO(reg);
}

export async function removeGuest(guestId: number): Promise<RegistrationDTO> {
  const guest = await idbGetById<RawGuest>("guests", guestId);
  if (!guest) throw new Error("Guest not found.");
  const regId = guest.registrationId;
  await idbDelete("guests", guestId);
  const reg = await idbGetById<RawRegistration>("registrations", regId);
  if (!reg) throw new Error("Registration not found.");
  return buildRegistrationDTO(reg);
}
