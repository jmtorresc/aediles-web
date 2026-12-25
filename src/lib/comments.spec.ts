import { describe, expect, it } from 'vitest'
import type { Comment } from '@/api/types'
import { threadComments } from './comments'

const c = (id: string, created: string, extra: Partial<Comment> = {}) =>
  ({ id, card_id: 'k', body: id, user: null, reactions: [], parent_id: null, pinned_at: null, pinned_by: null, edited_at: null, version: 1, created_at: created, ...extra }) as Comment

describe('threadComments', () => {
  it('agrupa las respuestas bajo su comentario, los hilos de más nuevo a más viejo', () => {
    const { threads } = threadComments([
      c('a', '2027-01-01T10:00:00Z'),
      c('b', '2027-01-02T10:00:00Z'),
      c('a2', '2027-01-03T10:00:00Z', { parent_id: 'a' }),
      c('a1', '2027-01-01T11:00:00Z', { parent_id: 'a' }),
    ])
    expect(threads.map((t) => [t.root.id, t.replies.map((r) => r.id)])).toEqual([['b', []], ['a', ['a1', 'a2']]])
  })

  it('las respuestas de un comentario borrado van sueltas', () => {
    const { threads } = threadComments([c('r', '2027-01-02T10:00:00Z', { parent_id: 'borrado' }), c('x', '2027-01-01T10:00:00Z')])
    expect(threads.map((t) => t.root.id)).toEqual(['r', 'x'])
  })

  it('devuelve el comentario fijado', () => {
    const { pinned } = threadComments([c('a', '2027-01-01T10:00:00Z'), c('b', '2027-01-02T10:00:00Z', { pinned_at: '2027-01-05T00:00:00Z' })])
    expect(pinned?.id).toBe('b')
    expect(threadComments([c('a', '2027-01-01T10:00:00Z')]).pinned).toBeNull()
  })
})
