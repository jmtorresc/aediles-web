import type { AppNotification } from '@/api/types'

/**
 * Invitaciones a un tablero o a un espacio (docs/notificaciones.md#invitaciones): por correo o por
 * nombre de usuario de Aediles, en un solo campo.
 */
export type Invitee = { email: string } | { username: string }

/** Lo que hay escrito: `ana@example.org` es un correo; `@ana` o `ana`, un nombre de usuario. */
export function parseInvitee(text: string): Invitee | null {
  const value = text.trim()
  if (/^[^\s@]+@[^\s@]+$/.test(value)) return { email: value }
  const username = value.replace(/^@/, '').toLowerCase()
  return /^[a-z0-9_]{3,32}$/.test(username) ? { username } : null
}

export type InvitationState = 'pending' | 'accepted' | 'declined' | 'revoked' | 'expired'

/** En qué está la invitación de un aviso; null si el aviso no es de una invitación. */
export function invitationState(n: Pick<AppNotification, 'invitation'>, now: number = Date.now()): InvitationState | null {
  if (!n.invitation) return null
  if (n.invitation.status !== 'pending') return n.invitation.status
  return Date.parse(n.invitation.expires_at) > now ? 'pending' : 'expired'
}
