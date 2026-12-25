/**
 * Tableros y plantillas de tablero por separado (docs/personalizacion.md#plantillas-de-tablero):
 * un tablero marcado como plantilla deja de salir con los demás (listados, destacados,
 * «Cambiar de tablero») y pasa a la sección «Plantillas» de su espacio de trabajo.
 */
export interface GroupableBoard {
  id: string
  name: string
  workspace_id: string
  is_template: boolean
  closed_at?: string | null
}

const byName = <T extends GroupableBoard>(a: T, b: T): number => a.name.localeCompare(b.name)
const open = (b: GroupableBoard): boolean => !b.closed_at

/** Los tableros de trabajo de un espacio (sin plantillas ni cerrados), por nombre. */
export function regularBoards<T extends GroupableBoard>(boards: Iterable<T>, workspaceId: string): T[] {
  return [...boards].filter((b) => b.workspace_id === workspaceId && open(b) && !b.is_template).sort(byName)
}

/** Las plantillas de un espacio (o de todos, sin `workspaceId`), por nombre. */
export function templateBoards<T extends GroupableBoard>(boards: Iterable<T>, workspaceId?: string): T[] {
  return [...boards].filter((b) => (workspaceId === undefined || b.workspace_id === workspaceId) && open(b) && b.is_template).sort(byName)
}

/** Lo que se ofrece en «Cambiar de tablero»: tableros abiertos sin plantillas, los destacados primero. */
export function switchableBoards<T extends GroupableBoard & { starred?: boolean }>(boards: Iterable<T>, query = ''): T[] {
  const q = normalize(query)
  return [...boards]
    .filter((b) => open(b) && !b.is_template && (!q || normalize(b.name).includes(q)))
    .sort((a, b) => Number(!!b.starred) - Number(!!a.starred) || byName(a, b))
}

/** Sin mayúsculas ni tildes, para buscar por nombre. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}
