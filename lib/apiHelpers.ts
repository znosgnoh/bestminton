import { NextRequest, NextResponse } from "next/server";
import { verifyAdminPin } from "@/lib/adminPin";
import { verifyMemberPin } from "@/lib/memberPin";
import { formatDatabaseError, logDatabaseError } from "@/lib/dbHealth";
import { isDatabaseConfigured } from "@/lib/dbConfig";

export function pinFromRequest(
  request: NextRequest,
  body?: { pin?: string }
): string | undefined {
  return body?.pin ?? request.headers.get("x-captain-pin") ?? undefined;
}

export function memberPinFromRequest(
  request: NextRequest,
  body?: { pin?: string }
): string | undefined {
  return body?.pin ?? request.headers.get("x-member-pin") ?? undefined;
}

function pinCheckResponse(
  pinCheck: { ok: true } | { ok: false; error: "missing" | "invalid" }
) {
  if (pinCheck.ok) return null;
  const status = pinCheck.error === "missing" ? 403 : 401;
  const message = pinCheck.error === "missing" ? "PIN required." : "Invalid PIN.";
  return NextResponse.json({ error: message }, { status });
}

export function requireAdminPin(pin?: string) {
  return pinCheckResponse(verifyAdminPin(pin));
}

/** Balances settle, cam settle, and kèo admin actions. */
export function requireMemberPin(pin?: string) {
  return pinCheckResponse(verifyMemberPin(pin));
}

/** Past-match registration edits require captain PIN when CAPTAIN_PIN is set. */
export function requirePastMatchAdminPin(
  request: NextRequest,
  scheduledAt: Date | string,
  body?: { pin?: string }
) {
  if (new Date(scheduledAt) >= new Date()) return null;
  return requireAdminPin(pinFromRequest(request, body));
}

/** True when self-registration is locked (cancelled, past match, or deadline passed). */
export function isRegistrationEditLocked(
  match: {
    scheduledAt: Date | string;
    registrationClosesAt?: Date | string | null;
    cancelledAt?: Date | string | null;
  },
  nowMs: number = Date.now()
): boolean {
  if (match.cancelledAt != null && match.cancelledAt !== "") return true;
  if (new Date(match.scheduledAt).getTime() < nowMs) return true;
  if (
    match.registrationClosesAt != null &&
    new Date(match.registrationClosesAt).getTime() <= nowMs
  ) {
    return true;
  }
  return false;
}

/**
 * Registration mutations are open while the match is upcoming and
 * (if set) before `registrationClosesAt`. After the match starts or the
 * deadline passes, captain PIN is required when CAPTAIN_PIN is set.
 */
export function requireRegistrationEditAccess(
  request: NextRequest,
  match: {
    scheduledAt: Date | string;
    registrationClosesAt?: Date | string | null;
    cancelledAt?: Date | string | null;
  },
  body?: { pin?: string }
) {
  if (match.cancelledAt != null && match.cancelledAt !== "") {
    return NextResponse.json({ error: "This match has been cancelled." }, { status: 409 });
  }
  if (!isRegistrationEditLocked(match)) return null;
  return requireAdminPin(pinFromRequest(request, body));
}

/**
 * When `maxPlayers` is set and adding `delta` would exceed capacity,
 * captain PIN is required (same localdev convenience as deadline: if
 * CAPTAIN_PIN is unset, allow). Otherwise return 409 Match is full.
 */
export function requireMatchCapacityAccess(
  request: NextRequest,
  match: { maxPlayers?: number | null },
  occupied: number,
  body?: { pin?: string },
  delta: number = 1
) {
  const max = match.maxPlayers;
  if (max == null) return null;
  if (occupied + delta <= max) return null;
  const pinDenied = requireAdminPin(pinFromRequest(request, body));
  if (!pinDenied) return null;
  return NextResponse.json({ error: "Match is full." }, { status: 409 });
}

export function requireDatabase() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "POSTGRES_PRISMA_URL is not set. Configure Postgres env vars for kèo and leaderboard features.",
      },
      { status: 503 }
    );
  }
  return null;
}

/** Log the real error in dev; return a useful 503 to clients when possible. */
export function databaseErrorResponse(err: unknown, context?: string) {
  logDatabaseError(context ?? "database", err);

  const payload: { error: string; detail?: string } = {
    error: formatDatabaseError(err),
  };

  if (process.env.NODE_ENV === "development" && err instanceof Error) {
    payload.detail = err.message;
  }

  return NextResponse.json(payload, { status: 503 });
}
