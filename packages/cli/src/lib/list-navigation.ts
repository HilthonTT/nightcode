/** Clamp an index into `[0, count - 1]`; returns 0 for an empty list. */
export function clampIndex(index: number, count: number): number {
  if (count <= 0) {
    return 0;
  }
  return Math.min(Math.max(index, 0), count - 1);
}
