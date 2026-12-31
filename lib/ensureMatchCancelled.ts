import { db } from "@/lib/db";

let ensured = false;
let inFlight: Promise<void> | null = null;

/**
 * Idempotent schema patch for preview/prod when `prisma migrate deploy`
 * did not run during the Vercel build (or a prior deploy left it stuck).
 */
export async function ensureMatchCancelledSchema(): Promise<void> {
  if (ensured) return;
  if (!inFlight) {
    inFlight = (async () => {
      await db.$executeRawUnsafe(
        `ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3)`
      );
      await db.$executeRawUnsafe(`
        DO $$ BEGIN
          ALTER TYPE "EmailEventType" ADD VALUE 'MATCH_CANCELLED';
        EXCEPTION
          WHEN duplicate_object THEN NULL;
        END $$;
      `);
      ensured = true;
    })().catch((err) => {
      inFlight = null;
      throw err;
    });
  }
  await inFlight;
}
