import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { pinFromRequest, requireAdminPin } from "@/lib/apiHelpers";
import { deferNotification } from "@/lib/email/defer";
import { notifyMatchCancelled } from "@/lib/email/events";
import { ensureMaxPlayersColumn } from "@/lib/ensureMaxPlayers";
import { isMatchCancelled } from "@/lib/matchCancelled";
import { MATCH_FULL_INCLUDE } from "@/lib/prismaIncludes";
import { revalidateMatchPages } from "@/lib/revalidate";
import { toDTO } from "@/lib/serialize";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await ensureMaxPlayersColumn();
  const { id: idStr } = await params;
  const id = parseInt(idStr);
  if (isNaN(id)) {
    return NextResponse.json({ error: "Invalid match ID." }, { status: 400 });
  }

  let body: { pin?: string } = {};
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
    if (existing.scheduledAt.getTime() < Date.now()) {
      return NextResponse.json(
        { error: "Past matches cannot be cancelled." },
        { status: 422 }
      );
    }
    if (isMatchCancelled(existing)) {
      const match = await db.match.findUniqueOrThrow({
        where: { id },
        include: MATCH_FULL_INCLUDE,
      });
      return NextResponse.json(toDTO(match));
    }

    const cancelledAt = new Date();
    const match = await db.match.update({
      where: { id },
      data: { cancelledAt },
      include: MATCH_FULL_INCLUDE,
    });
    revalidateMatchPages(id);
    deferNotification(() =>
      notifyMatchCancelled({
        matchId: id,
        cancelledAt,
        title: existing.title,
        venue: existing.venue,
        scheduledAt: existing.scheduledAt,
        hours: existing.hours,
        recipientIds: existing.registrations.map((r) => r.memberId),
      })
    );
    return NextResponse.json(toDTO(match));
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    }
    throw err;
  }
}
