// PROTOTYPE (#2): readability x chain-mode toggles + time acceleration. Winners get adopted in #3, the rest deleted.
import './style.css'
import opentype from 'opentype.js'
import { buildChain, contourLength, chainPeriod, groupRanges, splitBudget, type Chain, type ChainMode } from './chains.ts'
import { chain as chainCentres, evaluate } from './dft.ts'
import { commandsToContours, normalize, type Contours, type PathCommand } from './path.ts'
import { formatHHMM, hourProgress, minuteProgress } from './time.ts'

type Readability = 'ghost' | 'persist' | 'partial'

const WIDTH = 1000 // normalised text width in path units
const FONT_URL = `${import.meta.env.BASE_URL}NotoSans-Bold-digits.ttf`
const MAX_CIRCLES = 1024
const TARGET_SAMPLES = 1024 // samples for a whole "00:00" string; groups get their length share

const params = new URLSearchParams(location.search)
const state = {
  read: (params.get('read') ?? 'ghost') as Readability,
  chain: (params.get('chain') ?? 'one') as ChainMode,
  speed: Number(params.get('speed') ?? 1),
  count: 150,
}

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <canvas id="c"></canvas>
  <div id="ctl">
    <label>circles <input id="count" type="range" min="3" max="${MAX_CIRCLES}" value="${state.count}" /> <span id="countv">${state.count}</span></label>
    <label>readability <select id="read"><option value="ghost">ghost + trace</option><option value="persist">persist</option><option value="partial">partial</option></select></label>
    <label>chains <select id="chain"><option value="one">one chain</option><option value="group">per group</option><option value="hm">hours + minutes</option></select></label>
    <label>speed <select id="speed"><option>1</option><option>10</option><option>30</option><option>60</option></select>x</label>
    <button id="jump">jump to :55</button> <button id="jumph">jump to hh:59:55</button>
    <span id="clock"></span>
  </div>
`
const $ = <T extends HTMLElement>(id: string) => document.querySelector<T>('#' + id)!
const canvas = $<HTMLCanvasElement>('c')
const ctx = canvas.getContext('2d')!
const slider = $<HTMLInputElement>('count')
const selRead = $<HTMLSelectElement>('read')
const selChain = $<HTMLSelectElement>('chain')
const selSpeed = $<HTMLSelectElement>('speed')
selRead.value = state.read
selChain.value = state.chain
selSpeed.value = String(state.speed)

function syncUrl() {
  const p = new URLSearchParams({ read: state.read, chain: state.chain, speed: String(state.speed) })
  history.replaceState(null, '', `?${p}`)
}

// accelerated clock
let anchorV = Date.now()
let anchorR = performance.now()
const now = () => new Date(anchorV + (performance.now() - anchorR) * state.speed)
function setSpeed(s: number) {
  anchorV = now().getTime(); anchorR = performance.now(); state.speed = s
}

let font: opentype.Font
let text = ''
let chains: Chain[] = []
let prevChains: (Chain | undefined)[] = []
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

function rebuild(str: string) {
  const perChar = layout(str)
  const groups = groupRanges(str, state.chain).map(([a, b]) => ({ key: str.slice(a, b), contours: perChar.slice(a, b).flat() }))
  const next: Chain[] = groups.map((g, i) => {
    const samples = Math.max(32, Math.round(contourLength(g.contours) * samplesPerUnit))
    const old = chains[i]
    // unchanged group (same text, same sample budget) keeps its chain: no rebuild
    return old && old.key === g.key && old.samples === samples ? old : buildChain(g.key, g.contours, samples)
  })
  prevChains = next.map((_, i) => chains[i])
  chains = next
  text = str
}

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

function resetAll() { chains = []; prevChains = []; text = '' }

slider.addEventListener('input', () => { state.count = Number(slider.value); $('countv').textContent = slider.value })
selRead.addEventListener('change', () => { state.read = selRead.value as Readability; syncUrl() })
selChain.addEventListener('change', () => { state.chain = selChain.value as ChainMode; resetAll(); syncUrl() })
selSpeed.addEventListener('change', () => { setSpeed(Number(selSpeed.value)); syncUrl() })
$('jump').addEventListener('click', () => {
  const d = now()
  anchorV = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), 55).getTime()
  anchorR = performance.now()
})

$('jumph').addEventListener('click', () => {
  const d = now()
  anchorV = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), 59, 55).getTime()
  anchorR = performance.now()
})

function resize() {
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(window.innerWidth * dpr)
  canvas.height = Math.round(window.innerHeight * dpr)
}
window.addEventListener('resize', resize)
resize()

/** Draw trail segments [from, to) (indices wrap), skipping pen-up steps. */
function segs(c: Chain, from: number, to: number) {
  ctx.beginPath()
  for (let i = from; i < to; i++) {
    if (c.penUp[i]) continue
    const a = c.trail[i], b = c.trail[(i + 1) % c.samples]
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y)
  }
  ctx.stroke()
}

function frame() {
  const d = now()
  const str = formatHHMM(d)
  if (str !== text) rebuild(str)
  applyCounts()
  const tMin = minuteProgress(d), tHour = hourProgress(d)
  $('clock').textContent = `${str}:${String(d.getSeconds()).padStart(2, '0')}`

  const dpr = window.devicePixelRatio || 1
  const w = canvas.width, h = canvas.height
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  const scale = (0.85 * w) / WIDTH
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.scale(scale, scale)
  ctx.lineJoin = 'round'
  const thin = Math.max(0.5, dpr) / scale
  const thick = Math.max(1.5, 2 * dpr) / scale

  chains.forEach((c, ci) => {
    const t = chainPeriod(state.chain, ci) === 'hour' ? tHour : tMin
    const centres = chainCentres(c.terms, t, c.count)
    ctx.lineWidth = thin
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

    const idx = Math.floor(t * c.samples)
    ctx.lineWidth = thick
    if (state.read === 'ghost') {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'
      segs(c, 0, c.samples)
    } else if (state.read === 'persist') {
      const p = prevChains[ci]
      if (p && p.trail.length === p.samples) {
        // previous minute remains where the pen has not yet overwritten it
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'
        segs(p, Math.floor(t * p.samples), p.samples)
      }
    }
    ctx.strokeStyle = '#fff'
    segs(c, 0, idx)
    const pen = centres[centres.length - 1]
    if (!c.penUp[idx]) {
      ctx.beginPath(); ctx.moveTo(c.trail[idx].x, c.trail[idx].y); ctx.lineTo(pen.x, pen.y); ctx.stroke()
    }
  })
  ctx.restore()
  requestAnimationFrame(frame)
}

font = opentype.parse(await (await fetch(FONT_URL)).arrayBuffer())
{
  // calibrate samples-per-length so a whole "00:00" gets TARGET_SAMPLES regardless of grouping
  samplesPerUnit = TARGET_SAMPLES / contourLength(layout('00:00').flat())
}
requestAnimationFrame(frame)
