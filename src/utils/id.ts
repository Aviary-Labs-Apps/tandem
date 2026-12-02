/**
 * Generates a collision-resistant identifier with the given prefix using `crypto.randomUUID()`
 * when available, falling back to timestamp plus random entropy in older runtimes.
 */
export function createId(prefix: string): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}
