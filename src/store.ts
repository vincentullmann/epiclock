/** Hover + selection ("follow") state shared by the canvas and the side table. Ids come from circleId(). */
/** What is under the pointer: a table row, a circle outline, a radius arm, or the drawn digits. */
export type HoverKind = 'row' | 'ring' | 'arm' | 'shape'
/** `hover` is a circle id for row/ring; arm and shape hovers are not tied to one circle (all arms / the whole drawing). */
export interface SelectionState { hover: string | null; hoverKind: HoverKind | null; selected: string | null }

export function createSelectionStore() {
  const state: SelectionState = { hover: null, hoverKind: null, selected: null }
  const subs = new Set<(s: Readonly<SelectionState>) => void>()
  const emit = () => subs.forEach((f) => f(state))
  return {
    get: (): Readonly<SelectionState> => state,
    subscribe(f: (s: Readonly<SelectionState>) => void) {
      subs.add(f)
      return () => subs.delete(f)
    },
    setHover(id: string | null, kind: HoverKind | null = id ? 'row' : null) {
      if (state.hover === id && state.hoverKind === kind) return
      state.hover = id
      state.hoverKind = kind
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
