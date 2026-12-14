import { falloff, rpm, type DrawnCircle } from './circles.ts'
import type { SelectionStore } from './store.ts'

/** Side table of every drawn circle, sorted by radius. Thin DOM layer over the shared selection store. */
export function createTable(root: HTMLElement, store: SelectionStore) {
  root.innerHTML = `<table><thead><tr><th>group</th><th>#</th><th>radius</th><th title="signed revolutions per minute; + = clockwise">rpm</th></tr></thead><tbody></tbody></table>`
  const tbody = root.querySelector('tbody')!
  const rows = new Map<string, HTMLTableRowElement>()
  let order: HTMLTableRowElement[] = []
  let chainOf: number[] = []
  let tinted: HTMLTableRowElement[] = []

  function render(circles: DrawnCircle[], periodSec = 60) {
    // grouped left to right, biggest circle first within each group
    const sorted = [...circles].sort((a, b) => a.chain - b.chain || b.r - a.r)
    const rank = new Map<number, number>()
    rows.clear()
    tinted = []
    const frag = document.createDocumentFragment()
    sorted.forEach((c) => {
      const n = (rank.get(c.chain) ?? 0) + 1
      rank.set(c.chain, n)
      const tr = document.createElement('tr')
      tr.dataset.id = c.id
      tr.innerHTML = `<td>${c.group}</td><td>${n}</td><td>${c.r.toFixed(1)}</td><td>${rpm(c.freq, periodSec)}</td>`
      rows.set(c.id, tr)
      frag.append(tr)
    })
    tbody.replaceChildren(frag)
    order = sorted.map((c) => rows.get(c.id)!)
    chainOf = sorted.map((c) => c.chain)
    paint()
  }

  function paint() {
    const { hover, hoverSource, selected } = store.get()
    root.style.setProperty('--hover-rgb', hoverSource === 'table' ? '59,130,246' : '34,197,94')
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
        if (!tr || chainOf[order.indexOf(tr)] !== chainOf[h] || tr.classList.contains('sel')) continue
        tr.style.background = `rgba(var(--hover-rgb),${(a * 0.6).toFixed(3)})`
        tinted.push(tr)
      }
    }
    const target = rows.get(hover ?? selected ?? '')
    target?.scrollIntoView({ block: 'nearest' })
  }

  const idOf = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>('tr[data-id]')?.dataset.id ?? null
  tbody.addEventListener('mouseover', (e) => store.setHover(idOf(e), 'table'))
  tbody.addEventListener('mouseleave', () => store.setHover(null))
  tbody.addEventListener('click', (e) => { const id = idOf(e); if (id) store.toggleSelect(id) })
  store.subscribe(paint)

  return { render }
}
