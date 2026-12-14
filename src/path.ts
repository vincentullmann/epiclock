export interface Pt { x: number; y: number }

/** Subset of opentype.js path commands we consume. */
export type PathCommand =
  | { type: 'M' | 'L'; x: number; y: number }
  | { type: 'Q'; x1: number; y1: number; x: number; y: number }
  | { type: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { type: 'Z' }

/** Closed outline split into contours (each an implicitly closed polygon). */
export type Contours = Pt[][]

/** Resampled path: `penUp[i]` means the segment from point i to i+1 (wrapping) is a hidden jump. */
export interface SampledPath { points: Pt[]; penUp: boolean[] }

const CURVE_STEPS = 12

/** Flatten glyph commands into polygon contours. */
export function commandsToContours(cmds: PathCommand[]): Contours {
  const contours: Contours = []
  let cur: Pt[] = []
  let last: Pt = { x: 0, y: 0 }
  const flush = () => {
    if (cur.length > 1) contours.push(cur)
    cur = []
  }
  for (const c of cmds) {
    if (c.type === 'M') {
      flush()
      last = { x: c.x, y: c.y }
      cur.push(last)
    } else if (c.type === 'L') {
      last = { x: c.x, y: c.y }
      cur.push(last)
    } else if (c.type === 'Q') {
      for (let i = 1; i <= CURVE_STEPS; i++) {
        const t = i / CURVE_STEPS, u = 1 - t
        cur.push({
          x: u * u * last.x + 2 * u * t * c.x1 + t * t * c.x,
          y: u * u * last.y + 2 * u * t * c.y1 + t * t * c.y,
        })
      }
      last = { x: c.x, y: c.y }
    } else if (c.type === 'C') {
      for (let i = 1; i <= CURVE_STEPS; i++) {
        const t = i / CURVE_STEPS, u = 1 - t
        cur.push({
          x: u ** 3 * last.x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t ** 3 * c.x,
          y: u ** 3 * last.y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t ** 3 * c.y,
        })
      }
      last = { x: c.x, y: c.y }
    } else {
      flush()
    }
  }
  flush()
  return contours
}

/** Uniform arc-length resample of the joined contours to n points. */
export function samplePath(contours: Contours, n: number): SampledPath {
  if (contours.length === 0 || n < 2) return { points: [], penUp: [] }
  // Build vertices with explicit per-segment penUp flag.
  const verts: Pt[] = []
  const segUp: boolean[] = [] // segUp[i]: segment verts[i] -> verts[i+1]
  for (const c of contours) {
    for (let i = 0; i < c.length; i++) {
      verts.push(c[i])
      segUp.push(false)
    }
    verts.push(c[0]) // close contour (drawn)
    segUp.push(true) // then jump to next contour start (or back to start for the last)
  }
  const m = verts.length
  const len: number[] = []
  let total = 0
  for (let i = 0; i < m; i++) {
    const a = verts[i], b = verts[(i + 1) % m]
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    len.push(l)
    total += l
  }
  if (total === 0) return { points: [], penUp: [] }
  const points: Pt[] = []
  const penUp: boolean[] = []
  let seg = 0
  let acc = 0 // arc length at start of seg
  for (let k = 0; k < n; k++) {
    const target = (k / n) * total
    while (seg < m - 1 && acc + len[seg] <= target) { acc += len[seg]; seg++ }
    const a = verts[seg], b = verts[(seg + 1) % m]
    const f = len[seg] === 0 ? 0 : (target - acc) / len[seg]
    points.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f })
    penUp.push(segUp[seg])
  }
  return { points, penUp }
}

/** Center on origin and scale so the bounding box width is `width`. */
export function normalize(contours: Contours, width: number): Contours {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const c of contours) for (const p of c) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
  }
  const s = width / (maxX - minX || 1)
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2
  return contours.map((c) => c.map((p) => ({ x: (p.x - cx) * s, y: (p.y - cy) * s })))
}
