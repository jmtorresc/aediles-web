import { describe, expect, it } from 'vitest'
import { invitationState, parseInvitee } from './invitations'

describe('parseInvitee', () => {
  it('distingue un correo de un nombre de usuario', () => {
    expect(parseInvitee(' ana@example.org ')).toEqual({ email: 'ana@example.org' })
    expect(parseInvitee('@Ana_Garcia')).toEqual({ username: 'ana_garcia' })
    expect(parseInvitee('ana_garcia')).toEqual({ username: 'ana_garcia' })
  })

  it('no acepta lo que no puede ser ninguno de los dos', () => {
    for (const text of ['', '@', '@an', 'ana garcia', 'ana@', '@ana@example.org', 'ana.garcia', 'a'.repeat(33)]) {
      expect(parseInvitee(text)).toBeNull()
    }
  })
})

describe('invitationState', () => {
  const now = Date.parse('2026-12-22T10:00:00Z')
  const invitation = (status: 'pending' | 'accepted', expires_at: string) =>
    ({ invitation: { id: 'i', target_name: 'Obra', role: 'member', status, expires_at } })

  it('solo está pendiente mientras no caduque', () => {
    expect(invitationState(invitation('pending', '2026-12-29T10:00:00Z'), now)).toBe('pending')
    expect(invitationState(invitation('pending', '2026-12-22T09:59:00Z'), now)).toBe('expired')
    expect(invitationState(invitation('accepted', '2026-12-22T09:59:00Z'), now)).toBe('accepted')
    expect(invitationState({ invitation: null }, now)).toBeNull()
  })
})
