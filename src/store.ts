/** Hover + selection ("follow") state shared by the canvas and the side table. Ids come from circleId(). */
/** Where a hover came from: the table (shown blue) or the circle line on the canvas (shown green). */
export type HoverSource = 'table' | 'canvas'
export interface SelectionState { hover: string | null; hoverSource: HoverSource; selected: string | null }

export function createSelectionStore() {
  const state: SelectionState = { hover: null, hoverSource: 'table', selected: null }
  const subs = new Set<(s: Readonly<SelectionState>) => void>()
  const emit = () => subs.forEach((f) => f(state))
  return {
    get: (): Readonly<SelectionState> => state,
    subscribe(f: (s: Readonly<SelectionState>) => void) {
      subs.add(f)
      return () => subs.delete(f)
    },
    setHover(id: string | null, source: HoverSource = state.hoverSource) {
      if (state.hover === id && (id === null || state.hoverSource === source)) return
      state.hover = id
      state.hoverSource = source
      emit()
    },
    select(id: string | null) {
      if (state.selected === id) return
      state.selected = id
      emit()
    },
    /** Click semantics: selecting the already-selected circle releases it. */
    toggleSelect(id: string) {
      this.select(state.selected === id ? null : id)
    },
  }
}
export type SelectionStore = ReturnType<typeof createSelectionStore>
