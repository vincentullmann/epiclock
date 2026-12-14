import './style.css'
import opentype from 'opentype.js'
import { buildChain, contourLength, groupRanges, splitBudget, type Chain, type ChainMode } from './chains.ts'
import { chain as chainCentres, evaluate } from './dft.ts'
import { commandsToContours, normalize, type Contours, type PathCommand } from './path.ts'
import { formatHHMM, minuteProgress } from './time.ts'

const WIDTH = 1000 // normalised text width in path units
const FONT_URL = `${import.meta.env.BASE_URL}NotoSans-Bold-digits.ttf`
const MAX_CIRCLES = 1024
const TARGET_SAMPLES = 1024 // samples for a whole "00:00" string; groups get their length share

const state = { chain: 'group' as ChainMode, count: 150 }

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <canvas id="c"></canvas>
  <div id="ctl">
    <label>circles <input id="count" type="range" min="3" max="${MAX_CIRCLES}" value="${state.count}" /> <span id="countv">${state.count}</span></label>
    <label>chains <select id="chain"><option value="group">per group</option><option value="one">one chain</option></select></label>
  </div>
`
const $ = <T extends HTMLElement>(id: string) => document.querySelector<T>('#' + id)!
const canvas = $<HTMLCanvasElement>('c')
const ctx = canvas.getContext('2d')!
const slider = $<HTMLInputElement>('count')
const selChain = $<HTMLSelectElement>('chain')
selChain.value = state.chain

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
}

/** Split the circle budget across chains by path length; refresh trails whose count changed. */
function applyCounts() {
  const counts = splitBudget(chains.map((c) => c.length), state.count)
  chains.forEach((c, i) => {
    const n = Math.min(counts[i], c.terms.length)
    if (n !== c.count || c.trail.length !== c.samples) {
      c.count = n
      c.trail = Array.from({ length: c.samples }, (_, k) => evaluate(c.terms, k / c.samples, n))
    }
  })
}

slider.addEventListener('input', () => { state.count = Number(slider.value); $('countv').textContent = slider.value })
selChain.addEventListener('change', () => { state.chain = selChain.value as ChainMode; chains = []; text = '' })

function resize() {
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(window.innerWidth * dpr)
  canvas.height = Math.round(window.innerHeight * dpr)
}
window.addEventListener('resize', resize)
resize()

function frame() {
  const d = new Date()
  const str = formatHHMM(d)
  if (str !== text) rebuild(str) // minute rollover: only changed groups rebuild, trace restarts
  applyCounts()
  const t = minuteProgress(d)

  const dpr = window.devicePixelRatio || 1
  const w = canvas.width, h = canvas.height
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  const scale = (0.85 * w) / WIDTH
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.scale(scale, scale)
  ctx.lineJoin = 'round'

  for (const c of chains) {
    const centres = chainCentres(c.terms, t, c.count)
    ctx.lineWidth = Math.max(0.5, dpr) / scale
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
    ctx.lineWidth = Math.max(1.5, 2 * dpr) / scale
    ctx.strokeStyle = '#fff'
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
  }
  ctx.restore()
  requestAnimationFrame(frame)
}

font = opentype.parse(await (await fetch(FONT_URL)).arrayBuffer())
// calibrate samples-per-length so a whole "00:00" gets TARGET_SAMPLES regardless of grouping
samplesPerUnit = TARGET_SAMPLES / contourLength(layout('00:00').flat())
requestAnimationFrame(frame)
