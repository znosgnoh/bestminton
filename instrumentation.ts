export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { isDatabaseConfigured } = await import("@/lib/dbConfig");
  if (!isDatabaseConfigured()) return;
  try {
    const { ensurePaynowMobileColumn } = await import("@/lib/ensurePaynowMobile");
    await ensurePaynowMobileColumn();
  } catch (err) {
    console.warn("[instrumentation] ensurePaynowMobileColumn:", err);
  }
  try {
    const { ensureMaxPlayersColumn } = await import("@/lib/ensureMaxPlayers");
    await ensureMaxPlayersColumn();
  } catch (err) {
    console.warn("[instrumentation] ensureMaxPlayersColumn:", err);
  }
  try {
    const { ensureMatchCancelledSchema } = await import("@/lib/ensureMatchCancelled");
    await ensureMatchCancelledSchema();
  } catch (err) {
    console.warn("[instrumentation] ensureMatchCancelledSchema:", err);
  }
}
