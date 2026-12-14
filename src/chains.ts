import { dft, type Term } from './dft.ts'
import { samplePath, type Contours, type Pt } from './path.ts'

export type ChainMode = 'one' | 'group' | 'hm'
export type Period = 'hour' | 'minute'

/** Split a time string into groups of char indices: one chain, or HH / : / MM (split at separators). */
export function groupRanges(text: string, mode: ChainMode): [number, number][] {
  if (mode === 'one') return [[0, text.length]]
  if (mode === 'hm') {
    // hours chain, and minutes chain carrying the colon so it redraws every minute
    const c = text.indexOf(':')
    return c < 0 ? [[0, text.length]] : [[0, c], [c, text.length]]
  }
  const out: [number, number][] = []
  let start = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ':') {
      if (i > start) out.push([start, i])
      out.push([i, i + 1])
      start = i + 1
    }
  }
  if (start < text.length) out.push([start, text.length])
  return out
}

/** How often a chain's group completes one loop. Only the hours chain of 'hm' is hourly. */
export function chainPeriod(mode: ChainMode, groupIndex: number): Period {
  return mode === 'hm' && groupIndex === 0 ? 'hour' : 'minute'
}

/** Split `total` across groups proportionally to weight (largest remainder), each at least `min`. Sums to total. */
export function splitBudget(weights: number[], total: number, min = 1): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  const base = weights.map((w) => Math.max(min, Math.floor((w / (sum || 1)) * total)))
  let rest = total - base.reduce((a, b) => a + b, 0)
  const order = weights
    .map((w, i) => ({ i, r: (w / (sum || 1)) * total - Math.floor((w / (sum || 1)) * total) }))
    .sort((a, b) => b.r - a.r)
  for (let k = 0; rest !== 0 && order.length; k = (k + 1) % order.length) {
    const i = order[k].i
    if (rest > 0) { base[i]++; rest-- } else if (base[i] > min) { base[i]--; rest++ }
    else if (order.every((o) => base[o.i] <= min)) break
  }
  return base
}

export function contourLength(contours: Contours): number {
  let l = 0
  for (const c of contours) for (let i = 0; i < c.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length]
    l += Math.hypot(b.x - a.x, b.y - a.y)
  }
  return l
}

/** One epicycle chain drawing one group of glyphs. */
export interface Chain {
  key: string // group text; unchanged groups keep their chain across minutes
  terms: Term[]
  penUp: boolean[]
  samples: number
  length: number
  count: number // circles drawn
  trail: Pt[] // pen position per loop step for current count
}

export function buildChain(key: string, contours: Contours, samples: number): Chain {
  const sampled = samplePath(contours, samples)
  const terms = dft(sampled.points)
  return { key, terms, penUp: sampled.penUp, samples, length: contourLength(contours), count: 0, trail: [] }
}
