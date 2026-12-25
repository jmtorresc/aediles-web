import type { Comment } from '@/api/types'

/**
 * Comentarios en hilo (docs/personalizacion.md#comentarios): un solo nivel, porque la API cuelga
 * cada respuesta de la raíz. Los hilos, del más reciente al más antiguo; dentro de cada uno, las
 * respuestas por orden. Si la raíz ya no existe, sus respuestas pasan a ser hilos sueltos.
 */
export interface Thread {
  root: Comment
  replies: Comment[]
}

const newestFirst = (a: Comment, b: Comment) => ((a.created_at ?? '') < (b.created_at ?? '') ? 1 : (a.created_at ?? '') > (b.created_at ?? '') ? -1 : 0)
const oldestFirst = (a: Comment, b: Comment) => -newestFirst(a, b)

export function threadComments(comments: Comment[]): { pinned: Comment | null; threads: Thread[] } {
  const byId = new Map(comments.map((c) => [c.id, c]))
  const roots = comments.filter((c) => !c.parent_id || !byId.has(c.parent_id)).sort(newestFirst)
  const replies = new Map<string, Comment[]>()
  for (const c of comments) {
    if (c.parent_id && byId.has(c.parent_id)) replies.set(c.parent_id, [...(replies.get(c.parent_id) ?? []), c])
  }
  const pinned = comments.filter((c) => c.pinned_at).sort((a, b) => ((a.pinned_at ?? '') < (b.pinned_at ?? '') ? 1 : -1))[0] ?? null
  return { pinned, threads: roots.map((root) => ({ root, replies: (replies.get(root.id) ?? []).sort(oldestFirst) })) }
}
