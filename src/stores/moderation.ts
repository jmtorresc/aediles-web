import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, ApiError } from '@/api/http'
import type { BlockedUser, Me, ReportReason, ReportSubject } from '@/api/types'
import { reloadServerConfig, useServerConfig } from '@/composables/useServerConfig'
import { useOpsStore } from './ops'
import { useReplicaStore } from './replica'

/** Una persona tal como la muestra la interfaz: basta para denunciarla o bloquearla. */
export interface Person {
  id: string
  name: string
  username?: string
  avatar_url?: string | null
}

/**
 * Lo que se denuncia. `person` es su autor (en un comentario) o la propia persona (en `user`):
 * da el título «Denunciar a…» y permite ofrecer «Bloquear también a…».
 */
export interface ReportTarget {
  type: ReportSubject
  id: string
  person?: Person | null
}

/**
 * Convivencia: términos de uso, denuncias y bloqueos. Los términos aceptados y la lista de
 * personas bloqueadas viajan con el perfil (`/me`); denunciar y bloquear necesitan conexión, no
 * pasan por la cola de operaciones.
 */
export const useModerationStore = defineStore('moderation', () => {
  const replica = useReplicaStore()
  const server = useServerConfig()

  /** Diálogos globales (en AppShell): qué se está denunciando y a quién se va a bloquear. */
  const reporting = ref<ReportTarget | null>(null)
  const blocking = ref<Person | null>(null)
  /** Personas bloqueadas con su nombre y su foto, para los ajustes (`null`: sin cargar). */
  const blockedPeople = ref<BlockedUser[] | null>(null)
  let refreshing: Promise<void> | null = null

  /** Un servidor antiguo no trae la lista en el perfil: no se ofrece denunciar ni bloquear. */
  const available = computed(() => Array.isArray(replica.me?.blocked_user_ids))
  const blockedIds = computed(() => new Set(replica.me?.blocked_user_ids ?? []))
  const isBlocked = (userId: string | null | undefined): boolean => !!userId && blockedIds.value.has(userId)
  const isMe = (userId: string | null | undefined): boolean => !!userId && userId === replica.me?.id

  /** ¿Hay que aceptar los términos antes de seguir? Solo si el servidor los tiene y dice que faltan. */
  const termsPending = computed(() => !!server.value?.terms_version && replica.me?.terms_accepted === false)

  /** Acepta los términos vigentes y reanuda lo que se hubiera quedado en la cola. */
  async function acceptTerms(): Promise<void> {
    const accept = (version: string | null | undefined) => api<{ data: Me }>('/me/terms', { method: 'POST', body: { version } })
    let response: { data: Me }
    try {
      response = await accept(server.value?.terms_version)
    } catch (error) {
      // 422: la versión ya no es la vigente (han cambiado con la página abierta); se pide la nueva
      if (!(error instanceof ApiError) || error.status !== 422) throw error
      const fresh = await reloadServerConfig()
      if (!fresh?.terms_version) throw error
      response = await accept(fresh.terms_version)
    }
    replica.me = response.data
    void useOpsStore().flush()
  }

  /**
   * Vuelve a pedir el perfil: el servidor ha respondido «terms_required» a una escritura, así que
   * los términos han cambiado y hay que enseñar la puerta. Una sola petición a la vez.
   */
  function refreshMe(): Promise<void> {
    if (!replica.me) return Promise.resolve()
    refreshing ??= api<{ data: Me }>('/me')
      .then(({ data }) => {
        if (replica.me) replica.me = data
      })
      .catch(() => undefined)
      .finally(() => {
        refreshing = null
      })
    return refreshing
  }

  function setBlocked(userId: string, blocked: boolean): void {
    if (!replica.me) return
    const others = (replica.me.blocked_user_ids ?? []).filter((id) => id !== userId)
    replica.me = { ...replica.me, blocked_user_ids: blocked ? [...others, userId] : others }
  }

  async function block(person: Person): Promise<void> {
    const { data } = await api<{ data: BlockedUser }>(`/me/blocks/${person.id}`, { method: 'PUT' })
    setBlocked(data.id, true)
    if (blockedPeople.value) blockedPeople.value = [...blockedPeople.value.filter((p) => p.id !== data.id), data].sort((a, b) => a.name.localeCompare(b.name))
  }

  async function unblock(person: Person): Promise<void> {
    await api(`/me/blocks/${person.id}`, { method: 'DELETE' })
    setBlocked(person.id, false)
    if (blockedPeople.value) blockedPeople.value = blockedPeople.value.filter((p) => p.id !== person.id)
  }

  async function loadBlocked(): Promise<void> {
    const { data } = await api<{ data: BlockedUser[] }>('/me/blocks')
    blockedPeople.value = data
    // La lista del servidor manda: el perfil pudo quedarse atrás (bloqueo hecho en otro dispositivo)
    if (replica.me) replica.me = { ...replica.me, blocked_user_ids: data.map((p) => p.id) }
  }

  async function report(target: ReportTarget, reason: ReportReason, details: string): Promise<void> {
    await api('/reports', {
      method: 'POST',
      body: { subject_type: target.type, subject_id: target.id, reason, ...(details.trim() ? { details: details.trim() } : {}) },
    })
  }

  function reset(): void {
    reporting.value = null
    blocking.value = null
    blockedPeople.value = null
  }

  return {
    reporting, blocking, blockedPeople, available, blockedIds, termsPending,
    isBlocked, isMe, acceptTerms, refreshMe, block, unblock, loadBlocked, report, reset,
  }
})
