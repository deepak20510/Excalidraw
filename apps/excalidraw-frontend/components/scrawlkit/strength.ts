/** 0 to 4. Drives the wall illustration; it is a hint, not a security check. */
export function strengthOf(p: string): number {
  if (!p) return 0;
  return Math.max(1, [p.length >= 8, /[a-z]/.test(p) && /[A-Z]/.test(p), /\d/.test(p), /[^A-Za-z0-9]/.test(p)].filter(Boolean).length);
}
