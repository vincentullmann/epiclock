import './style.css'
import opentype from 'opentype.js'
import { buildChain, contourLength, groupRanges, splitBudget, type Chain, type ChainMode } from './chains.ts'
import { followStep, followZoomFor, fitCamera, panBy, zoomAt, type Camera } from './camera.ts'
import { circleId, distToSegment, falloff, pickArm, pickRing, type DrawnCircle } from './circles.ts'
import { chain as chainCentres, evaluate } from './dft.ts'
import { commandsToContours, normalize, type Contours, type PathCommand } from './path.ts'
import { createSelectionStore } from './store.ts'
import { createTable } from './table.ts'
import { formatHHMM, minuteProgress } from './time.ts'

const WIDTH = 1000 // normalised text width in path units
const FONT_URL = `${import.meta.env.BASE_URL}NotoSans-Bold-digits.ttf`
const MAX_CIRCLES = 1024
const TARGET_SAMPLES = 1024 // samples for a whole "00:00" string; groups get their length share

const state = { chain: 'one' as ChainMode, count: 150 }

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <div id="stage">
    <canvas id="c"></canvas>
    <div id="ctl">
      <label>circles <input id="count" type="range" min="3" max="${MAX_CIRCLES}" value="${state.count}" /> <span id="countv">${state.count}</span></label>
      <label>chains <select id="chain"><option value="one">one chain</option><option value="group">per group</option></select></label>
      <button id="pause">Pause</button>
      <button id="fit">Fit</button>
      <button id="ptoggle">circles table</button>
    </div>
  </div>
  <aside id="panel"></aside>
`
const $ = <T extends HTMLElement>(id: string) => document.querySelector<T>('#' + id)!
const canvas = $<HTMLCanvasElement>('c')
const ctx = canvas.getContext('2d')!
const slider = $<HTMLInputElement>('count')
const selChain = $<HTMLSelectElement>('chain')
selChain.value = state.chain

const store = createSelectionStore()
const table = createTable($('panel'), store)
let cam: Camera = fitCamera()
let zoomGoal: number | null = null
let drawn: DrawnCircle[] = []
let tableDirty = true
let lastT = 0 // loop position of the last frame, for hit-testing the drawn trace
let order: DrawnCircle[] = [] // the table's order: by group, then radius descending
let cssW = 1, cssH = 1
const baseScale = () => (0.85 * cssW) / WIDTH // px per world unit at zoom 1

let font: opentype.Font
let text = ''
let chains: Chain[] = []
let samplesPerUnit = 1

/** Per-character contours in one shared coordinate frame, normalised together so groups stay aligned. */
function layout(str: string): Contours[] {
  const perChar: Contours[] = []
  font.forEachGlyph(str, 0, 0, 200, undefined, (glyph, x, y, fs) => {
    perChar.push(commandsToContours(glyph.getPath(x, y, fs).commands as PathCommand[]))
  })
  const flat = normalize(perChar.flat(), WIDTH)
  let k = 0
  return perChar.map((c) => flat.slice(k, (k += c.length)))
}

/** Rebuild chains for a new string. Groups whose text and sample budget are unchanged keep their chain. */
function rebuild(str: string) {
  const perChar = layout(str)
  const groups = groupRanges(str, state.chain).map(([a, b]) => ({ key: str.slice(a, b), contours: perChar.slice(a, b).flat() }))
  chains = groups.map((g, i) => {
    const samples = Math.max(32, Math.round(contourLength(g.contours) * samplesPerUnit))
    const old = chains[i]
    return old && old.key === g.key && old.samples === samples ? old : buildChain(g.key, g.contours, samples)
  })
  text = str
  tableDirty = true
}

/** Split the circle budget across chains by path length; refresh trails whose count changed. */
function applyCounts() {
  const counts = splitBudget(chains.map((c) => c.length), state.count)
  chains.forEach((c, i) => {
    const n = Math.min(counts[i], c.terms.length)
    if (n !== c.count || c.trail.length !== c.samples) {
      c.count = n
      tableDirty = true
      c.trail = Array.from({ length: c.samples }, (_, k) => evaluate(c.terms, k / c.samples, n))
    }
  })
}

slider.addEventListener('input', () => { state.count = Number(slider.value); $('countv').textContent = slider.value })
selChain.addEventListener('change', () => { state.chain = selChain.value as ChainMode; chains = []; text = ''; store.select(null) })
$('fit').addEventListener('click', () => { cam = fitCamera(); zoomGoal = null; store.select(null) })
$('ptoggle').addEventListener('click', () => document.body.classList.toggle('panel-open'))


function resize() {
  const dpr = window.devicePixelRatio || 1
  cssW = canvas.clientWidth || 1
  cssH = canvas.clientHeight || 1
  canvas.width = Math.round(cssW * dpr)
  canvas.height = Math.round(cssH * dpr)
}
new ResizeObserver(resize).observe(canvas)
resize()

// ---- interaction: wheel/pinch zoom, drag pan, hover, click-to-follow ----
const pointers = new Map<number, { x: number; y: number }>()
let downAt: { x: number; y: number } | null = null
let moved = false
const local = (e: { clientX: number; clientY: number }) => {
  const r = canvas.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}
const toWorld = (p: { x: number; y: number }) => {
  const k = baseScale() * cam.zoom
  return { x: cam.x + (p.x - cssW / 2) / k, y: cam.y + (p.y - cssH / 2) / k }
}
type Target = { kind: 'ring' | 'arm'; circle: DrawnCircle } | { kind: 'shape' } | null
/** What the pointer is over: the nearest of a circle outline, a radius arm, or the drawn digits. */
function pickTarget(p: { x: number; y: number }): Target {
  const w = toWorld(p)
  const ppu = baseScale() * cam.zoom
  const ring = pickRing(drawn, w.x, w.y, ppu)
  const arm = pickArm(drawn, w.x, w.y, ppu)
  let best: { dist: number; target: Target } | null = null
  if (ring) best = { dist: ring.dist, target: { kind: 'ring', circle: ring.circle } }
  if (arm && (!best || arm.dist <= best.dist)) best = { dist: arm.dist, target: { kind: 'arm', circle: arm.circle } }
  if (!best || best.dist > 3) { // the drawing only wins when it is clearly closer than any circle line
    for (const c of chains) {
      const idx = Math.floor(lastT * c.samples)
      for (let i = 0; i < idx; i++) {
        if (c.penUp[i]) continue
        const dist = distToSegment(w.x, w.y, c.trail[i].x, c.trail[i].y, c.trail[i + 1].x, c.trail[i + 1].y) * ppu
        if (dist <= 6 && (!best || dist < best.dist)) best = { dist, target: { kind: 'shape' } }
      }
    }
  }
  return best?.target ?? null
}
function release() { zoomGoal = null; store.select(null) }

canvas.addEventListener('wheel', (e) => {
  e.preventDefault()
  // while following, zoom about the viewport centre (the followed circle) so the zoom does not fight the follow
  const p = store.get().selected ? { x: cssW / 2, y: cssH / 2 } : local(e)
  cam = zoomAt(cam, Math.exp(-e.deltaY * 0.0015), p.x, p.y, baseScale(), cssW, cssH)
  zoomGoal = null
}, { passive: false })

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId)
  const p = local(e)
  pointers.set(e.pointerId, p)
  if (pointers.size === 1) { downAt = p; moved = false } else moved = true
})
canvas.addEventListener('pointermove', (e) => {
  const p = local(e)
  const prev = pointers.get(e.pointerId)
  if (!prev) {
    if (e.pointerType === 'mouse') {
      const t = pickTarget(p)
      if (!t) store.setHover(null)
      else if (t.kind === 'shape') store.setHover(null, 'shape')
      else if (t.kind === 'arm') store.setHover(null, 'arm')
      else store.setHover(t.circle.id, 'ring')
    }
    return
  }
  if (pointers.size === 1) {
    if (!moved && downAt && Math.hypot(p.x - downAt.x, p.y - downAt.y) > 4) { moved = true; release() } // drag releases follow
    if (moved) cam = panBy(cam, p.x - prev.x, p.y - prev.y, baseScale())
  } else if (pointers.size === 2) {
    const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)![1]
    const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(p.x - other.x, p.y - other.y)
    const following = store.get().selected !== null
    const mid = following ? { x: cssW / 2, y: cssH / 2 } : { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 }
    const midPrev = { x: (prev.x + other.x) / 2, y: (prev.y + other.y) / 2 }
    if (d0 > 0) cam = zoomAt(cam, d1 / d0, mid.x, mid.y, baseScale(), cssW, cssH)
    if (!following) cam = panBy(cam, mid.x - midPrev.x, mid.y - midPrev.y, baseScale())
    zoomGoal = null
  }
  pointers.set(e.pointerId, p)
})
const up = (e: PointerEvent) => {
  const wasClick = pointers.size === 1 && !moved
  pointers.delete(e.pointerId)
  if (!wasClick) return
  const hit = pickTarget(local(e))
  if (hit && hit.kind !== 'shape') store.toggleSelect(hit.circle.id) // click on an outline or arm follows that circle
}
canvas.addEventListener('pointerup', up)
canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId))
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') store.setHover(null) })
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') release()
  const step = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : 0
  if (!step || !order.length) return
  e.preventDefault()
  // jump one circle up (bigger) / down (smaller) within the group, from the followed or hovered circle
  const cur = order.findIndex((c) => c.id === (store.get().selected ?? store.get().hover))
  if (cur < 0) { store.select(order[step > 0 ? 0 : order.length - 1].id); return }
  const next = order[cur + step]
  if (next && next.chain === order[cur].chain) store.select(next.id) // stays within the group
})

// selecting a circle (click, table row, arrow key) sets the zoom to frame it; the follow itself runs per frame.
// Only a change of the *selection* does this: hover changes fire the store too and must not touch the camera.
let lastSelected: string | null = null
store.subscribe((s) => {
  if (s.selected === lastSelected) return
  lastSelected = s.selected
  if (!s.selected) { zoomGoal = null; return }
  const c = drawn.find((d) => d.id === s.selected)
  if (c) zoomGoal = followZoomFor(c.r, baseScale(), cssW, cssH)
})
canvas.addEventListener('pointermove', () => { canvas.style.cursor = ['ring', 'arm'].includes(store.get().hoverKind ?? '') ? 'pointer' : 'default' })

const RING = '#ff3b30' // circle outline on hover / click
const ARM = '#22c55e' // circle radius arm (+ centre dot) on hover / click
const SHAPE = '#3b82f6' // the drawn shape (digits) while the digits are hovered

// pause: freeze the clock; on resume the lost time is subtracted so the clock continues where it stopped
let pausedAt: number | null = null
let pausedTotal = 0
const clockNow = () => new Date((pausedAt ?? Date.now()) - pausedTotal)
function togglePause() {
  if (pausedAt === null) pausedAt = Date.now()
  else { pausedTotal += Date.now() - pausedAt; pausedAt = null }
  $('pause').textContent = pausedAt === null ? 'Pause' : 'Play'
}
$('pause').addEventListener('click', (e) => { togglePause(); (e.currentTarget as HTMLElement).blur() }) // blur: space must not re-trigger the focused button
window.addEventListener('keydown', (e) => {
  if (e.key !== ' ' || (e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') return
  e.preventDefault()
  togglePause()
})
let lastFrame = performance.now()

function frame(nowMs: number) {
  const dt = Math.min(0.1, (nowMs - lastFrame) / 1000)
  lastFrame = nowMs
  const d = clockNow()
  const str = formatHHMM(d)
  if (str !== text) rebuild(str) // minute rollover: only changed groups rebuild, trace restarts
  applyCounts()
  const t = minuteProgress(d)
  lastT = t

  // geometry of every drawn circle at time t
  drawn = []
  const centresOf = chains.map((c, ci) => {
    const centres = chainCentres(c.terms, t, c.count)
    for (let i = 0; i < c.count; i++) {
      const term = c.terms[i]
      drawn.push({ id: circleId(ci, i), chain: ci, group: c.key, freq: term.freq, r: term.amp, cx: centres[i].x, cy: centres[i].y, tipX: centres[i + 1].x, tipY: centres[i + 1].y })
    }
    return centres
  })
  if (tableDirty) { table.render(drawn); order = [...drawn].sort((a, b) => a.chain - b.chain || b.r - a.r); tableDirty = false }

  // follow the selected circle; if it no longer exists (e.g. after a rollover) the follow ends
  const selId = store.get().selected
  if (selId) {
    const sel = drawn.find((c) => c.id === selId)
    if (sel) cam = followStep(cam, { x: sel.cx, y: sel.cy }, zoomGoal, dt)
    else store.select(null)
  }

  const dpr = window.devicePixelRatio || 1
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const scale = baseScale() * cam.zoom // css px per world unit
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.translate(cssW / 2, cssH / 2)
  ctx.scale(scale, scale)
  ctx.translate(-cam.x, -cam.y)
  ctx.lineJoin = 'round'
  const px = 1 / scale // one css pixel in world units

  chains.forEach((c, ci) => {
    const centres = centresOf[ci]
    ctx.lineWidth = px
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'
    ctx.beginPath()
    for (let i = 0; i < centres.length - 1; i++) {
      const r = c.terms[i].amp
      if (r * scale < 0.5) continue
      ctx.moveTo(centres[i].x + r, centres[i].y)
      ctx.arc(centres[i].x, centres[i].y, r, 0, 2 * Math.PI)
    }
    ctx.stroke()
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'
    ctx.beginPath()
    centres.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
    ctx.stroke()

    // partial: only the trace so far; pen-up segments are not drawn
    const idx = Math.floor(t * c.samples)
    ctx.lineWidth = 2 * px
    ctx.strokeStyle = store.get().hoverKind === 'shape' ? SHAPE : '#fff'
    ctx.beginPath()
    for (let i = 0; i < idx; i++) {
      if (c.penUp[i]) continue
      ctx.moveTo(c.trail[i].x, c.trail[i].y)
      ctx.lineTo(c.trail[i + 1].x, c.trail[i + 1].y)
    }
    const pen = centres[centres.length - 1]
    if (!c.penUp[idx]) {
      ctx.moveTo(c.trail[idx].x, c.trail[idx].y)
      ctx.lineTo(pen.x, pen.y)
    }
    ctx.stroke()
  })

  // Hover highlights exactly one kind of element:
  //  - an arm      -> all radius arms (green), nothing else
  //  - the digits  -> the drawing (blue, above)
  //  - an outline / table row -> that circle's outline (red) and, for a row, its arm (green), neighbours fading out
  // The followed circle always shows outline + arm at full strength.
  const { hover, hoverKind, selected } = store.get()
  if (hoverKind === 'arm') {
    ctx.strokeStyle = ARM
    ctx.lineWidth = 2 * px
    ctx.beginPath()
    for (const c of drawn) { ctx.moveTo(c.cx, c.cy); ctx.lineTo(c.tipX, c.tipY) }
    ctx.stroke()
  }
  const strength = new Map<string, number>()
  const hi = hover ? order.findIndex((c) => c.id === hover) : -1
  if (hi >= 0) {
    for (let k = -8; k <= 8; k++) {
      const c = order[hi + k]
      const a = c && falloff(k)
      if (c && a && c.chain === order[hi].chain) strength.set(c.id, a) // neighbours stay within the group
    }
  }
  if (selected) strength.set(selected, 1)
  const byId = new Map(drawn.map((c) => [c.id, c]))
  for (const [id, a] of strength) {
    const c = byId.get(id)
    if (!c) continue
    const withArm = id === selected || hoverKind === 'row'
    ctx.globalAlpha = a
    ctx.lineWidth = 2 * px
    ctx.strokeStyle = RING
    ctx.beginPath(); ctx.arc(c.cx, c.cy, c.r, 0, 2 * Math.PI); ctx.stroke()
    if (!withArm) continue
    ctx.strokeStyle = ctx.fillStyle = ARM
    ctx.beginPath(); ctx.moveTo(c.cx, c.cy); ctx.lineTo(c.tipX, c.tipY); ctx.stroke()
    ctx.beginPath(); ctx.arc(c.cx, c.cy, 3 * px, 0, 2 * Math.PI); ctx.fill()
  }
  ctx.globalAlpha = 1
  requestAnimationFrame(frame)
}

font = opentype.parse(await (await fetch(FONT_URL)).arrayBuffer())
// calibrate samples-per-length so a whole "00:00" gets TARGET_SAMPLES regardless of grouping
samplesPerUnit = TARGET_SAMPLES / contourLength(layout('00:00').flat())
requestAnimationFrame(frame)
