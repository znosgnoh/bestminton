-- Captain can cancel a scheduled match; registered players are emailed.
-- IF NOT EXISTS: safe when runtime ensureMatchCancelledSchema already patched prod/preview
ALTER TABLE "Match" ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3);

ALTER TYPE "EmailEventType" ADD VALUE IF NOT EXISTS 'MATCH_CANCELLED';
