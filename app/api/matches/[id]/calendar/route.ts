import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireDatabase } from "@/lib/apiHelpers";
import { buildMatchIcs, matchIcsFilename } from "@/lib/calendar";
import { ensureMaxPlayersColumn } from "@/lib/ensureMaxPlayers";
import { isMatchCancelled } from "@/lib/matchCancelled";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: idStr } = await params;
  const id = parseInt(idStr);
  if (isNaN(id)) {
    return NextResponse.json({ error: "Invalid match ID." }, { status: 400 });
  }

  const unavailable = requireDatabase();
  if (unavailable) return unavailable;

  await ensureMaxPlayersColumn();
  const match = await db.match.findUnique({ where: { id } });
  if (!match) {
    return NextResponse.json({ error: "Match not found." }, { status: 404 });
  }

  const cancelled = isMatchCancelled(match);
  const ics = buildMatchIcs(match, { method: cancelled ? "CANCEL" : "PUBLISH" });
  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": cancelled
        ? "text/calendar; charset=utf-8; method=CANCEL"
        : "text/calendar; charset=utf-8; method=PUBLISH",
      "Content-Disposition": `attachment; filename="${matchIcsFilename(match)}"`,
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}
