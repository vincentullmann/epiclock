import type { Pt } from './path.ts'

/** One epicycle: rotates at `freq` cycles per loop with the given radius and starting phase. */
export interface Term { freq: number; re: number; im: number; amp: number; phase: number }

/** Signed frequency for bin k of n (…, -2, -1, 0, 1, 2, …). */
function binFreq(k: number, n: number): number {
  return k <= n / 2 ? k : k - n
}

/** Discrete Fourier transform of a complex path (x + iy), terms sorted by radius descending. */
export function dft(points: Pt[]): Term[] {
  const n = points.length
  const terms: Term[] = []
  for (let k = 0; k < n; k++) {
    let re = 0, im = 0
    for (let j = 0; j < n; j++) {
      const a = (-2 * Math.PI * k * j) / n
      const c = Math.cos(a), s = Math.sin(a)
      re += points[j].x * c - points[j].y * s
      im += points[j].x * s + points[j].y * c
    }
    re /= n; im /= n
    terms.push({ freq: binFreq(k, n), re, im, amp: Math.hypot(re, im), phase: Math.atan2(im, re) })
  }
  return terms.sort((a, b) => b.amp - a.amp)
}

/** Sum the first `count` terms at loop position t in [0, 1): the pen position. */
export function evaluate(terms: Term[], t: number, count = terms.length): Pt {
  let x = 0, y = 0
  const m = Math.min(count, terms.length)
  for (let i = 0; i < m; i++) {
    const { freq, amp, phase } = terms[i]
    const a = 2 * Math.PI * freq * t + phase
    x += amp * Math.cos(a)
    y += amp * Math.sin(a)
  }
  return { x, y }
}

/** Centre of each circle in the chain at t (cumulative sums), first entry is the origin. */
export function chain(terms: Term[], t: number, count = terms.length): Pt[] {
  const out: Pt[] = [{ x: 0, y: 0 }]
  let x = 0, y = 0
  const m = Math.min(count, terms.length)
  for (let i = 0; i < m; i++) {
    const { freq, amp, phase } = terms[i]
    const a = 2 * Math.PI * freq * t + phase
    x += amp * Math.cos(a)
    y += amp * Math.sin(a)
    out.push({ x, y })
  }
  return out
}
