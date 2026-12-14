/** View onto the world: `x,y` is the world point at the viewport centre; `zoom` multiplies the base fit scale. */
export interface Camera { x: number; y: number; zoom: number }

export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 2000
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))

export const fitCamera = (): Camera => ({ x: 0, y: 0, zoom: 1 })

/** Zoom by `factor` keeping the world point under screen point (sx, sy) fixed. `scale` = base px per world unit. */
export function zoomAt(cam: Camera, factor: number, sx: number, sy: number, scale: number, w: number, h: number): Camera {
  const zoom = clampZoom(cam.zoom * factor)
  const k1 = scale * cam.zoom, k2 = scale * zoom
  const wx = cam.x + (sx - w / 2) / k1
  const wy = cam.y + (sy - h / 2) / k1
  return { x: wx - (sx - w / 2) / k2, y: wy - (sy - h / 2) / k2, zoom }
}

/** Drag the world by (dx, dy) screen pixels. */
export function panBy(cam: Camera, dx: number, dy: number, scale: number): Camera {
  const k = scale * cam.zoom
  return { ...cam, x: cam.x - dx / k, y: cam.y - dy / k }
}

/** Zoom that frames a circle of world radius `r` at roughly a quarter of the viewport. */
export function followZoomFor(r: number, scale: number, w: number, h: number): number {
  return clampZoom((0.25 * Math.min(w, h)) / (Math.max(r, 1e-6) * scale))
}

/** One smoothing step toward the followed point (and optional goal zoom, in log space). dt in seconds. */
export function followStep(cam: Camera, target: { x: number; y: number }, goalZoom: number | null, dt: number): Camera {
  const a = 1 - Math.exp(-dt * 8)
  const zoom = goalZoom === null ? cam.zoom : Math.exp(Math.log(cam.zoom) + (Math.log(goalZoom) - Math.log(cam.zoom)) * a)
  return { x: cam.x + (target.x - cam.x) * a, y: cam.y + (target.y - cam.y) * a, zoom }
}
