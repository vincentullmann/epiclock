import { falloff, rpm, type DrawnCircle } from './circles.ts'
import type { SelectionStore } from './store.ts'

/** Side table of every drawn circle, sorted by radius. Thin DOM layer over the shared selection store. */
export function createTable(root: HTMLElement, store: SelectionStore) {
  root.innerHTML = `<table><thead><tr><th>#</th><th>group</th><th>radius</th><th title="signed revolutions per minute; + = clockwise">rpm</th></tr></thead><tbody></tbody></table>`
  const tbody = root.querySelector('tbody')!
  const rows = new Map<string, HTMLTableRowElement>()
  let order: HTMLTableRowElement[] = []
  let tinted: HTMLTableRowElement[] = []

  function render(circles: DrawnCircle[], periodSec = 60) {
    const sorted = [...circles].sort((a, b) => b.r - a.r)
    rows.clear()
    tinted = []
    const frag = document.createDocumentFragment()
    sorted.forEach((c, i) => {
      const tr = document.createElement('tr')
      tr.dataset.id = c.id
      tr.innerHTML = `<td>${i + 1}</td><td>${c.group}</td><td>${c.r.toFixed(1)}</td><td>${rpm(c.freq, periodSec)}</td>`
      rows.set(c.id, tr)
      frag.append(tr)
    })
    tbody.replaceChildren(frag)
    order = sorted.map((c) => rows.get(c.id)!)
    paint()
  }

  function paint() {
    const { hover, selected } = store.get()
    for (const [id, tr] of rows) {
      tr.classList.toggle('hover', id === hover)
      tr.classList.toggle('sel', id === selected)
    }
    // neighbours of the hovered row get a fading tint
    for (const tr of tinted) tr.style.background = ''
    tinted = []
    const h = hover ? order.indexOf(rows.get(hover)!) : -1
    for (let d = 1; h >= 0; d++) {
      const a = falloff(d)
      if (!a) break
      for (const tr of [order[h - d], order[h + d]]) {
        if (!tr || tr.classList.contains('sel')) continue
        tr.style.background = `rgba(255,59,48,${(a * 0.6).toFixed(3)})`
        tinted.push(tr)
      }
    }
    const target = rows.get(hover ?? selected ?? '')
    target?.scrollIntoView({ block: 'nearest' })
  }

  const idOf = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>('tr[data-id]')?.dataset.id ?? null
  tbody.addEventListener('mouseover', (e) => store.setHover(idOf(e)))
  tbody.addEventListener('mouseleave', () => store.setHover(null))
  tbody.addEventListener('click', (e) => { const id = idOf(e); if (id) store.toggleSelect(id) })
  store.subscribe(paint)

  return { render }
}
