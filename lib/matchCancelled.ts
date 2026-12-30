/** True when the captain has cancelled this session. */
export function isMatchCancelled(match: {
  cancelledAt?: Date | string | null;
}): boolean {
  return match.cancelledAt != null && match.cancelledAt !== "";
}
