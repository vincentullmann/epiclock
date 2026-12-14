/** Time string shown by the clock, e.g. "09:41". */
export function formatHHMM(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Fraction of the current wall-clock minute elapsed, in [0, 1). 0 at :00.000. */
export function minuteProgress(d: Date): number {
  return (d.getSeconds() * 1000 + d.getMilliseconds()) / 60000
}
