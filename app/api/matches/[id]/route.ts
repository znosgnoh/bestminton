import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { pinFromRequest, requireAdminPin } from "@/lib/apiHelpers";
import { deferNotification } from "@/lib/email/defer";
import { notifyMatchCancelled } from "@/lib/email/events";
import { ensureMaxPlayersColumn } from "@/lib/ensureMaxPlayers";
import { isMatchCancelled } from "@/lib/matchCancelled";
import { parseMaxPlayersField } from "@/lib/matchCapacity";
import { MATCH_FULL_INCLUDE } from "@/lib/prismaIncludes";
import { revalidateMatchPages } from "@/lib/revalidate";
import { toDTO } from "@/lib/serialize";
import { parseYoutubeUrlField } from "@/lib/youtube";
import { computeSettlement, parseSettlementDetails } from "@/lib/settlement";
import type { SettlementDetails } from "@/lib/settlement";

export const dynamic = "force-dynamic";

const CACHE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
};

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: idStr } = await params;
  const id = parseInt(idStr);
  if (isNaN(id)) {
    return NextResponse.json({ error: "Invalid match ID." }, { status: 400 });
  }

  await ensureMaxPlayersColumn();
  const match = await db.match.findUnique({ where: { id }, include: MATCH_FULL_INCLUDE });
  if (!match) {
    return NextResponse.json({ error: "Match not found." }, { status: 404 });
  }
  return NextResponse.json(toDTO(match), { headers: CACHE_HEADERS });
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await ensureMaxPlayersColumn();
  const { id: idStr } = await params;
  const id = parseInt(idStr);
  if (isNaN(id)) {
    return NextResponse.json({ error: "Invalid match ID." }, { status: 400 });
  }

  let body: {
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
    pin?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const pinDenied = requireAdminPin(pinFromRequest(request, body));
  if (pinDenied) return pinDenied;

  try {
    const existing = await db.match.findUniqueOrThrow({ where: { id } });

    const settlementFields = [
      "hours",
      "totalCost",
      "paidByMemberId",
      "shuttlecockRecipientMemberId",
      "settlementDetails",
    ] as const;
    if (existing.synced && settlementFields.some((f) => f in body)) {
      return NextResponse.json(
        { error: "Cannot modify settlement data for a synced match." },
        { status: 422 }
      );
    }

    const data: Prisma.MatchUpdateInput = {};
    if (body.title !== undefined) data.title = body.title.trim();
    if (body.venue !== undefined) data.venue = body.venue.trim();
    if (body.scheduledAt !== undefined) {
      const d = new Date(body.scheduledAt);
      if (isNaN(d.getTime())) {
        return NextResponse.json({ error: "Invalid scheduledAt date." }, { status: 400 });
      }
      data.scheduledAt = d;
    }
    if (body.hours !== undefined) data.hours = body.hours;
    if (body.totalCost !== undefined) data.totalCost = body.totalCost;
    if (body.paidByMemberId !== undefined) {
      data.paidBy = body.paidByMemberId
        ? { connect: { id: body.paidByMemberId } }
        : { disconnect: true };
    }
    if (body.shuttlecockRecipientMemberId !== undefined) {
      data.shuttlecockRecipient = body.shuttlecockRecipientMemberId
        ? { connect: { id: body.shuttlecockRecipientMemberId } }
        : { disconnect: true };
    }
    if (body.youtubeUrl !== undefined) {
      const parsed = parseYoutubeUrlField(body.youtubeUrl);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      data.youtubeUrl = parsed.url;
    }
    if (body.isTournament !== undefined) {
      data.isTournament = Boolean(body.isTournament);
    }
    if (body.registrationClosesAt !== undefined) {
      if (body.registrationClosesAt === null || body.registrationClosesAt === "") {
        data.registrationClosesAt = null;
      } else {
        const closes = new Date(body.registrationClosesAt);
        if (isNaN(closes.getTime())) {
          return NextResponse.json(
            { error: "Invalid registrationClosesAt date." },
            { status: 400 }
          );
        }
        data.registrationClosesAt = closes;
      }
    }
    if (body.maxPlayers !== undefined) {
      const parsed = parseMaxPlayersField(body.maxPlayers);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      if (parsed.value !== undefined) {
        data.maxPlayers = parsed.value;
      }
    }
    if (body.settlementDetails !== undefined) {
      if (body.settlementDetails === null) {
        data.settlementDetails = Prisma.DbNull;
      } else {
        const details = parseSettlementDetails(body.settlementDetails);
        if (!details) {
          return NextResponse.json({ error: "Invalid settlement details." }, { status: 400 });
        }
        const computed = computeSettlement(details);
        data.settlementDetails = details;
        data.hours = computed.courtHours;
        data.totalCost = computed.totalCost;
      }
    }

    const match = await db.match.update({ where: { id }, data, include: MATCH_FULL_INCLUDE });
    revalidateMatchPages(id);
    return NextResponse.json(toDTO(match));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    }
    throw err;
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: idStr } = await params;
  const id = parseInt(idStr);
  if (isNaN(id)) {
    return NextResponse.json({ error: "Invalid match ID." }, { status: 400 });
  }

  let body: { confirmSynced?: boolean; pin?: string } = {};
  try {
    const text = await request.text();
    if (text) body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const pinDenied = requireAdminPin(pinFromRequest(request, body));
  if (pinDenied) return pinDenied;

  try {
    const existing = await db.match.findUniqueOrThrow({
      where: { id },
      include: { registrations: { select: { memberId: true } } },
    });
    if (existing.synced && !body.confirmSynced) {
      return NextResponse.json(
        {
          error:
            "This match has been recorded to the ledger. Pass confirmSynced: true to delete anyway.",
        },
        { status: 409 }
      );
    }

    const shouldNotifyCancel =
      existing.scheduledAt.getTime() >= Date.now() &&
      !isMatchCancelled(existing) &&
      existing.registrations.length > 0;
    const recipientIds = existing.registrations.map((r) => r.memberId);
    const cancelledAt = new Date();

    await db.match.delete({ where: { id } });
    if (shouldNotifyCancel) {
      deferNotification(() =>
        notifyMatchCancelled({
          matchId: id,
          cancelledAt,
          title: existing.title,
          venue: existing.venue,
          scheduledAt: existing.scheduledAt,
          hours: existing.hours,
          recipientIds,
        })
      );
    }
    revalidateMatchPages(id);
    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    }
    throw err;
  }
}
