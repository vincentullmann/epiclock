/** A circle currently drawn on screen, in world units. */
export interface DrawnCircle {
  id: string
  chain: number
  group: string // text of the glyph group the chain draws
  freq: number // cycles per loop (signed)
  r: number
  cx: number
  cy: number
  tipX: number
  tipY: number
}

/**
 * Identity of an epicycle: its chain and radius rank within it. Rank (not frequency) survives
 * minute rollovers: a new string reshuffles which frequencies are big, but rank k always exists
 * while the chain draws more than k circles.
 */
export const circleId = (chain: number, rank: number) => `${chain}:${rank}`

/** Highlight strength for a circle `d` places away (in radius order) from the hovered one: 1, .55, .3, .17, .09, then 0. */
export function falloff(d: number): number {
  const a = 0.55 ** Math.abs(d)
  return a < 0.07 ? 0 : a
}

/**
 * Signed revolutions per minute for frequency k on a loop of `periodSec` seconds.
 * A 60 s loop gives k rpm, a 1 s loop gives 60k. Positive = clockwise on screen (canvas y points down).
 */
export const rpm = (freq: number, periodSec = 60) => (freq * 60) / periodSec

/**
 * Nearest ring to a world point within `tolPx` screen pixels. Rings smaller than `minPx` screen
 * pixels in radius are not pickable. `pxPerUnit` converts world units to screen pixels.
 */
export function pickCircle(circles: DrawnCircle[], wx: number, wy: number, pxPerUnit: number, tolPx = 6, minPx = 4): DrawnCircle | null {
  return pickRing(circles, wx, wy, pxPerUnit, tolPx, minPx)?.circle ?? null
}

export interface Hit { circle: DrawnCircle; dist: number }

/** Like pickCircle but also returns the screen-pixel distance to the ring. */
export function pickRing(circles: DrawnCircle[], wx: number, wy: number, pxPerUnit: number, tolPx = 6, minPx = 4): Hit | null {
  let best: Hit | null = null
  for (const c of circles) {
    if (c.r * pxPerUnit < minPx) continue
    const dist = Math.abs(Math.hypot(wx - c.cx, wy - c.cy) - c.r) * pxPerUnit
    if (dist <= tolPx && (!best || dist < best.dist)) best = { circle: c, dist }
  }
  return best
}

/** Distance from point p to segment ab (any consistent unit). */
export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** Nearest radius arm (centre to tip) within `tolPx`; arms shorter than `minPx` on screen are not pickable. */
export function pickArm(circles: DrawnCircle[], wx: number, wy: number, pxPerUnit: number, tolPx = 6, minPx = 4): Hit | null {
  let best: Hit | null = null
  for (const c of circles) {
    if (c.r * pxPerUnit < minPx) continue
    const dist = distToSegment(wx, wy, c.cx, c.cy, c.tipX, c.tipY) * pxPerUnit
    if (dist <= tolPx && (!best || dist < best.dist)) best = { circle: c, dist }
  }
  return best
}
