import { describe, expect, it } from 'vitest'
import { circleId, falloff, pickCircle, rpm, type DrawnCircle } from './circles.ts'
import { createSelectionStore } from './store.ts'

const circ = (id: string, cx: number, cy: number, r: number): DrawnCircle =>
  ({ id, chain: 0, group: 'x', freq: 1, r, cx, cy, tipX: cx + r, tipY: cy })

describe('circles', () => {
  it('rpm: k on a 60 s loop is k rpm, on a 1 s loop 60k; sign kept', () => {
    expect(rpm(3)).toBe(3)
    expect(rpm(-2, 60)).toBe(-2)
    expect(rpm(2, 1)).toBe(120)
    expect(rpm(-1, 1)).toBe(-60)
  })
  it('circleId is chain + rank', () => {
    expect(circleId(1, 3)).toBe('1:3')
  })
  it('falloff: full at 0, decaying and symmetric, zero far away', () => {
    expect(falloff(0)).toBe(1)
    expect(falloff(1)).toBeCloseTo(0.55)
    expect(falloff(-2)).toBe(falloff(2))
    expect(falloff(1)).toBeGreaterThan(falloff(2))
    expect(falloff(10)).toBe(0)
  })
  it('picks the nearest ring within tolerance', () => {
    const cs = [circ('a', 0, 0, 100), circ('b', 0, 0, 104)]
    expect(pickCircle(cs, 100, 0, 1, 6)?.id).toBe('a')
    expect(pickCircle(cs, 103, 0, 1, 6)?.id).toBe('b')
    expect(pickCircle(cs, 50, 0, 1, 6)).toBeNull()
  })
  it('does not pick rings too small to see; tolerance is in screen px', () => {
    expect(pickCircle([circ('s', 0, 0, 1)], 1, 0, 1, 6, 4)).toBeNull()
    expect(pickCircle([circ('s', 0, 0, 1)], 1, 0, 10, 6, 4)?.id).toBe('s')
    expect(pickCircle([circ('a', 0, 0, 100)], 102, 0, 10, 6)).toBeNull() // 20 px away
  })
})

describe('selection store', () => {
  it('notifies on change only, and toggling the selected id releases it', () => {
    const s = createSelectionStore()
    let n = 0
    s.subscribe(() => n++)
    s.setHover('a'); s.setHover('a')
    expect(n).toBe(1)
    s.toggleSelect('a')
    expect(s.get().selected).toBe('a')
    s.toggleSelect('a')
    expect(s.get().selected).toBeNull()
    expect(n).toBe(3)
  })
})
