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

/** Stable identity of an epicycle: its chain and frequency (radius rank changes across rollovers). */
export const circleId = (chain: number, freq: number) => `${chain}:${freq}`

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
  let best: DrawnCircle | null = null
  let bestD = tolPx
  for (const c of circles) {
    if (c.r * pxPerUnit < minPx) continue
    const d = Math.abs(Math.hypot(wx - c.cx, wy - c.cy) - c.r) * pxPerUnit
    if (d <= bestD) { best = c; bestD = d }
  }
  return best
}
