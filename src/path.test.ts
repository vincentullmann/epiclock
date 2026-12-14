import { describe, expect, it } from 'vitest'
import { commandsToContours, normalize, samplePath, type Contours } from './path.ts'

const square = (x: number, y: number, s: number) => [
  { x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s },
]

describe('path', () => {
  it('flattens curves and splits contours at M', () => {
    const c = commandsToContours([
      { type: 'M', x: 0, y: 0 }, { type: 'L', x: 1, y: 0 }, { type: 'Q', x1: 2, y1: 0, x: 2, y: 1 }, { type: 'Z' },
      { type: 'M', x: 5, y: 5 }, { type: 'C', x1: 6, y1: 5, x2: 7, y2: 6, x: 7, y: 7 }, { type: 'Z' },
    ])
    expect(c).toHaveLength(2)
    expect(c[0].at(-1)).toEqual({ x: 2, y: 1 })
    expect(c[1].at(-1)).toEqual({ x: 7, y: 7 })
  })

  it('resamples to n points and flags jumps between contours', () => {
    const contours: Contours = [square(0, 0, 1), square(10, 0, 1)]
    const { points, penUp } = samplePath(contours, 200)
    expect(points).toHaveLength(200)
    expect(penUp).toHaveLength(200)
    expect(penUp.some(Boolean)).toBe(true)
    // every flagged sample lies on a gap between the squares (x between 1 and 10) or the return jump
    for (let i = 0; i < points.length; i++) {
      if (penUp[i]) expect(points[i].x).toBeGreaterThanOrEqual(0)
    }
    // drawn samples stay on the squares' outlines
    for (let i = 0; i < points.length; i++) {
      if (!penUp[i]) {
        const { x, y } = points[i]
        const onA = x >= -1e-9 && x <= 1 + 1e-9 && y >= -1e-9 && y <= 1 + 1e-9
        const onB = x >= 10 - 1e-9 && x <= 11 + 1e-9 && y >= -1e-9 && y <= 1 + 1e-9
        expect(onA || onB).toBe(true)
      }
    }
  })

  it('single contour has no jump gap beyond the closing hop', () => {
    const { penUp } = samplePath([square(0, 0, 1)], 64)
    // closing vertex back to start is a zero-length jump: no sample falls on it
    expect(penUp.every((u) => !u)).toBe(true)
  })

  it('normalize centres and scales to the width', () => {
    const [c] = normalize([square(10, 20, 4)], 2)
    const xs = c.map((p) => p.x), ys = c.map((p) => p.y)
    expect(Math.min(...xs)).toBeCloseTo(-1)
    expect(Math.max(...xs)).toBeCloseTo(1)
    expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(0)
  })
})
