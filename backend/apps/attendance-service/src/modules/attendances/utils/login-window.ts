const LOGIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export function nextLoginAt(submittedAt: Date | null, now: Date): string | null {
  if (!submittedAt) return null;
  const retryAt = submittedAt.getTime() + LOGIN_COOLDOWN_MS;
  return retryAt > now.getTime() ? new Date(retryAt).toISOString() : null;
}
