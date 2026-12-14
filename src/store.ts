/** Hover + selection ("follow") state shared by the canvas and the side table. Ids come from circleId(). */
export interface SelectionState { hover: string | null; selected: string | null }

export function createSelectionStore() {
  const state: SelectionState = { hover: null, selected: null }
  const subs = new Set<(s: Readonly<SelectionState>) => void>()
  const emit = () => subs.forEach((f) => f(state))
  return {
    get: (): Readonly<SelectionState> => state,
    subscribe(f: (s: Readonly<SelectionState>) => void) {
      subs.add(f)
      return () => subs.delete(f)
    },
    setHover(id: string | null) {
      if (state.hover === id) return
      state.hover = id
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
