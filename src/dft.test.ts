import { describe, expect, it } from 'vitest'
import { dft, evaluate } from './dft.ts'
import type { Pt } from './path.ts'

const ring = (n: number): Pt[] =>
  Array.from({ length: n }, (_, j) => {
    const a = (2 * Math.PI * j) / n
    return { x: Math.cos(a) * (1 + 0.3 * Math.cos(3 * a)), y: Math.sin(a) + 0.2 * Math.sin(5 * a) }
  })

describe('dft', () => {
  it('round-trips: inverse at sample times reproduces the input', () => {
    const pts = ring(64)
    const terms = dft(pts)
    pts.forEach((p, j) => {
      const q = evaluate(terms, j / pts.length)
      expect(q.x).toBeCloseTo(p.x, 9)
      expect(q.y).toBeCloseTo(p.y, 9)
    })
  })

  it('sorts terms by radius descending', () => {
    const terms = dft(ring(64))
    for (let i = 1; i < terms.length; i++) expect(terms[i - 1].amp).toBeGreaterThanOrEqual(terms[i].amp)
  })

  it('a pure circle is a single term at +1 cycle per loop', () => {
    const n = 32
    const pts = Array.from({ length: n }, (_, j) => ({ x: Math.cos((2 * Math.PI * j) / n), y: Math.sin((2 * Math.PI * j) / n) }))
    const [top] = dft(pts)
    expect(top.freq).toBe(1)
    expect(top.amp).toBeCloseTo(1)
  })

  it('truncating terms gives a coarser approximation', () => {
    const pts = ring(64)
    const terms = dft(pts)
    const err = (count: number) =>
      pts.reduce((s, p, j) => {
        const q = evaluate(terms, j / pts.length, count)
        return s + Math.hypot(q.x - p.x, q.y - p.y)
      }, 0)
    expect(err(3)).toBeGreaterThan(err(64))
  })
})
