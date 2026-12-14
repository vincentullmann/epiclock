import { describe, expect, it } from 'vitest'
import { fitCamera, followStep, followZoomFor, MAX_ZOOM, MIN_ZOOM, panBy, zoomAt } from './camera.ts'

const W = 800, H = 600, S = 0.8
const toWorld = (c: { x: number; y: number; zoom: number }, sx: number, sy: number) => ({
  x: c.x + (sx - W / 2) / (S * c.zoom),
  y: c.y + (sy - H / 2) / (S * c.zoom),
})

describe('camera', () => {
  it('zoomAt keeps the point under the cursor fixed', () => {
    const c0 = { x: 10, y: -5, zoom: 2 }
    const before = toWorld(c0, 123, 456)
    const c1 = zoomAt(c0, 3, 123, 456, S, W, H)
    const after = toWorld(c1, 123, 456)
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
    expect(c1.zoom).toBeCloseTo(6)
  })
  it('clamps zoom', () => {
    expect(zoomAt(fitCamera(), 1e9, 0, 0, S, W, H).zoom).toBe(MAX_ZOOM)
    expect(zoomAt(fitCamera(), 1e-9, 0, 0, S, W, H).zoom).toBe(MIN_ZOOM)
  })
  it('panBy moves the world with the pointer', () => {
    const c0 = { x: 0, y: 0, zoom: 2 }
    const before = toWorld(c0, 100, 100)
    const c1 = panBy(c0, 50, -20, S)
    const after = toWorld(c1, 150, 80) // the same world point is now under the moved pointer
    expect(after.x).toBeCloseTo(before.x)
    expect(after.y).toBeCloseTo(before.y)
  })
  it('followStep converges to the target and goal zoom', () => {
    let c = fitCamera()
    for (let i = 0; i < 200; i++) c = followStep(c, { x: 40, y: -10 }, 50, 1 / 60)
    expect(c.x).toBeCloseTo(40, 1)
    expect(c.y).toBeCloseTo(-10, 1)
    expect(c.zoom).toBeCloseTo(50, 0)
  })
  it('followStep leaves zoom alone without a goal', () => {
    expect(followStep({ x: 0, y: 0, zoom: 7 }, { x: 1, y: 1 }, null, 0.1).zoom).toBe(7)
  })
  it('followZoomFor frames small circles more tightly', () => {
    expect(followZoomFor(1, S, W, H)).toBeGreaterThan(followZoomFor(100, S, W, H))
  })
})
