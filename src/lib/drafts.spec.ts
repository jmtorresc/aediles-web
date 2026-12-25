import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearDrafts, loadDraft, saveDraft } from './drafts'

describe('borradores de comentarios', () => {
  beforeEach(() => localStorage.clear())

  it('guarda y recupera por cuenta, tarjeta y respuesta', () => {
    saveDraft('u1', 'c1', 'A medias')
    saveDraft('u1', 'c1', 'Respuesta', 'p1')
    expect(loadDraft('u1', 'c1')).toBe('A medias')
    expect(loadDraft('u1', 'c1', 'p1')).toBe('Respuesta')
    expect(loadDraft('u2', 'c1')).toBe('')
    expect(loadDraft(undefined, 'c1')).toBe('')
  })

  it('vacío lo quita, y al cerrar la sesión no queda ninguno', () => {
    saveDraft('u1', 'c1', 'Algo')
    saveDraft('u1', 'c1', '   ')
    expect(loadDraft('u1', 'c1')).toBe('')
    saveDraft('u1', 'c2', 'Otro')
    clearDrafts()
    expect(localStorage.getItem('aediles.commentDrafts')).toBeNull()
  })

  it('caducan a los 30 días y se guardan como mucho 50', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-01-01T00:00:00Z'))
    saveDraft('u1', 'viejo', 'x')
    vi.setSystemTime(new Date('2027-02-15T00:00:00Z'))
    expect(loadDraft('u1', 'viejo')).toBe('')
    for (let i = 0; i < 55; i++) {
      vi.setSystemTime(new Date(Date.UTC(2027, 1, 15, 0, i)))
      saveDraft('u1', `c${i}`, 'x')
    }
    expect(Object.keys(JSON.parse(localStorage.getItem('aediles.commentDrafts')!))).toHaveLength(50)
    expect(loadDraft('u1', 'c0')).toBe('')
    expect(loadDraft('u1', 'c54')).toBe('x')
    vi.useRealTimers()
  })
})
