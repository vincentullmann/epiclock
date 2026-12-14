import './style.css'
import opentype from 'opentype.js'
import { chain, dft, evaluate, type Term } from './dft.ts'
import { commandsToContours, normalize, samplePath, type Pt, type PathCommand } from './path.ts'
import { formatHHMM, minuteProgress } from './time.ts'

const SAMPLES = 1024
const WIDTH = 1000 // normalised text width in path units
const FONT_URL = `${import.meta.env.BASE_URL}NotoSans-Bold-digits.ttf`

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <canvas id="c"></canvas>
  <label id="ctl">circles <input id="count" type="range" min="1" max="${SAMPLES}" value="150" /> <span id="countv">150</span></label>
`
const canvas = document.querySelector<HTMLCanvasElement>('#c')!
const ctx = canvas.getContext('2d')!
const slider = document.querySelector<HTMLInputElement>('#count')!
const sliderVal = document.querySelector<HTMLSpanElement>('#countv')!

let font: opentype.Font
let text = ''
let terms: Term[] = []
let penUp: boolean[] = []
let trail: Pt[] = [] // trail[i] = pen position at loop step i for the current circle count
let count = Number(slider.value)

function rebuildTrail() {
  trail = Array.from({ length: SAMPLES }, (_, i) => evaluate(terms, i / SAMPLES, count))
}

function rebuild(next: string) {
  text = next
  const cmds = font.getPath(text, 0, 0, 200).commands as PathCommand[]
  const contours = normalize(commandsToContours(cmds), WIDTH)
  const sampled = samplePath(contours, SAMPLES)
  terms = dft(sampled.points)
  penUp = sampled.penUp
  rebuildTrail()
}

slider.addEventListener('input', () => {
  count = Number(slider.value)
  sliderVal.textContent = String(count)
  if (terms.length) rebuildTrail()
})

function resize() {
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(window.innerWidth * dpr)
  canvas.height = Math.round(window.innerHeight * dpr)
}
window.addEventListener('resize', resize)
resize()

function frame() {
  const now = new Date()
  const str = formatHHMM(now)
  if (str !== text) rebuild(str) // minute rollover: new coefficients, trace restarts

  const t = minuteProgress(now)
  const dpr = window.devicePixelRatio || 1
  const w = canvas.width, h = canvas.height
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  const scale = (0.85 * w) / WIDTH
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.scale(scale, scale)

  // circles
  const centres = chain(terms, t, count)
  ctx.lineWidth = Math.max(0.5, dpr) / scale
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'
  ctx.beginPath()
  for (let i = 0; i < centres.length - 1; i++) {
    const r = terms[i].amp
    if (r * scale < 0.5) continue
    ctx.moveTo(centres[i].x + r, centres[i].y)
    ctx.arc(centres[i].x, centres[i].y, r, 0, 2 * Math.PI)
  }
  ctx.stroke()
  // arms
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'
  ctx.beginPath()
  centres.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
  ctx.stroke()

  // trace so far; pen-up segments are not drawn
  const idx = Math.floor(t * SAMPLES)
  const pen = centres[centres.length - 1]
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = Math.max(1.5, 2 * dpr) / scale
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (let i = 0; i < idx; i++) {
    if (penUp[i]) continue
    ctx.moveTo(trail[i].x, trail[i].y)
    ctx.lineTo(trail[i + 1].x, trail[i + 1].y)
  }
  if (!penUp[idx]) {
    ctx.moveTo(trail[idx].x, trail[idx].y)
    ctx.lineTo(pen.x, pen.y)
  }
  ctx.stroke()
  ctx.restore()
  requestAnimationFrame(frame)
}

const buf = await (await fetch(FONT_URL)).arrayBuffer()
font = opentype.parse(buf)
requestAnimationFrame(frame)
