import type { components } from './schema'

/**
 * Tipos de las entidades, a partir del contrato OpenAPI (Api/openapi/v1.json, `npm run api:types`)
 * con algunos campos afinados donde el contrato es más laxo.
 */
type S = components['schemas']

export type LabelColor = S['LabelColor']
export type BoardRole = S['BoardRole']
export type WorkspaceRole = S['WorkspaceRole']
export type BoardVisibility = S['BoardVisibility']

/** Búsqueda guardada de la cuenta (docs/busqueda.md#búsquedas-guardadas). */
export interface SavedSearch {
  id: string
  name: string
  query: string
}

export type Me = Omit<S['MeResource'], 'notification_prefs' | 'saved_searches'> & {
  notification_prefs: Record<string, boolean>
  saved_searches?: SavedSearch[]
  /** ¿Ha aceptado los términos de uso vigentes? Un servidor antiguo no lo trae (no hay puerta). */
  terms_accepted?: boolean
  /** Personas que la cuenta ha bloqueado. */
  blocked_user_ids?: string[]
}

/** Persona bloqueada (GET /me/blocks). */
export interface BlockedUser {
  id: string
  name: string
  username: string
  avatar_url: string | null
}

/** Lo que se puede denunciar y los motivos (POST /reports). */
export type ReportSubject = 'card' | 'comment' | 'attachment' | 'board' | 'user'
export const REPORT_REASONS = ['spam', 'harassment', 'hate', 'sexual', 'violence', 'illegal', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]
export type UserSummary = S['UserSummaryResource']
export type Workspace = Omit<S['WorkspaceResource'], 'settings'> & { settings: Record<string, boolean> }
export type Label = S['LabelResource']
export type BoardList = S['BoardListResource']
export type ChecklistItem = S['ChecklistItemResource']
export type Attachment = S['AttachmentResource']
export type Device = S['DeviceResource']

/**
 * Configuración pública del servidor (GET /api/v1/config). Solo lo que usa la web; el contrato
 * generado tipa mal `min_app_versions`.
 */
export interface ServerConfig {
  server_version?: string
  registration: 'open' | 'invitation' | 'closed'
  register_url: string | null
  min_app_versions?: Record<string, string>
  /** Términos de uso y política de privacidad: páginas públicas del servidor. Uno antiguo no las trae. */
  terms_url?: string | null
  privacy_url?: string | null
  /** Versión vigente de los términos: la que se acepta con POST /me/terms. */
  terms_version?: string | null
}

/** Tablero borrado que la cuenta puede restaurar (docs/personalizacion.md#papelera-de-tableros). */
export interface DeletedBoard {
  id: string
  workspace_id: string
  name: string
  background: BoardBackground | null
  deleted_at: string
  purge_at: string
}

/** Tarjeta borrada de un tablero (docs/personalizacion.md#papelera-de-tarjetas). */
export interface DeletedCard {
  id: string
  number: number | null
  title: string
  list_id: string | null
  list_name: string | null
  /** Si vuelve a su lista; si no, irá al final de la primera lista abierta. */
  list_open: boolean
  deleted_at: string
  deleted_by: { id: string; name: string } | null
  purge_at: string
  can_restore: boolean
}

/** Fondo de tablero (docs/personalizacion.md#fondos-de-tablero). */
export interface BoardBackground {
  type: 'color' | 'gradient' | 'image'
  /** Clave de la paleta, `#rrggbb` o, en las imágenes, su nombre (32 hexadecimales). */
  value: string
  /** Tono medio de la imagen (`#rrggbb`). */
  color?: string
}

export type Board = Omit<S['BoardResource'], 'background' | 'lists' | 'cards' | 'labels' | 'members' | 'settings' | 'custom_fields'> & {
  background: BoardBackground
  settings: Record<string, boolean>
}

export type CustomFieldType = S['CustomFieldResource']['type']

export interface CustomFieldOption {
  id: string
  name: string
  color: LabelColor | null
}

/** Campo personalizado de un tablero (docs/personalizacion.md). */
export type CustomField = Omit<S['CustomFieldResource'], 'options'> & { options: CustomFieldOption[] }

/** Valor de un campo: texto, número, fecha ISO, `true` o el id de una opción. */
export type CustomFieldValue = string | number | boolean

export interface CardBadges {
  comments: number
  attachments: number
  checklist_items: number
  checklist_items_checked: number
}

export interface Recurrence {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly'
  interval?: number
  by_weekday?: number[]
  until?: string | null
}

export type Card = Omit<S['CardResource'], 'label_ids' | 'member_ids' | 'badges' | 'cover' | 'recurrence' | 'custom_fields'> & {
  label_ids: string[]
  member_ids: string[]
  custom_fields: { field_id: string; value: CustomFieldValue }[]
  badges: CardBadges
  cover: { color?: LabelColor; attachment_id?: string; size?: 'normal' | 'full' } | null
  recurrence: Recurrence | null
}

/** Tarjeta del Planificador: trae su tablero y su lista, que quizá aún no estén cargados. */
export type PlannerCard = Card & {
  board: { id: string; name: string; background: BoardBackground } | null
  list: { id: string; name: string } | null
}

export type CardDetail = Card & {
  watching: boolean
  checklists: Checklist[]
  attachments: Attachment[]
}

export type Checklist = Omit<S['ChecklistResource'], 'items'> & { items?: ChecklistItem[] }

export interface Reaction {
  emoji: string
  count: number
  mine?: boolean
  user_ids: string[]
}

export type Comment = Omit<S['CommentResource'], 'reactions' | 'user'> & {
  user: UserSummary | null
  reactions: Reaction[]
}

export interface Member {
  user: UserSummary
  role: string
  joined_at: string | null
}

export interface BoardMember extends UserSummary {
  role: BoardRole
  joined_at: string | null
}

export interface Activity {
  id: string
  type: string
  board_id: string | null
  card_id: string | null
  user: UserSummary | null
  /** Regla que lo hizo (si no fue una persona), con su nombre de entonces. */
  automation?: { id: string; name: string | null } | null
  data: Record<string, string | number | boolean | null>
  created_at: string
}

export interface AppNotification {
  id: string
  type: string
  actor: { id: string; name: string; username: string } | null
  board: { id: string; name: string } | null
  card: { id: string; title: string } | null
  /** Solo en las invitaciones (`board.invited`, `workspace.invited`). */
  invitation?: { id: string; target_name: string; role: string; status: 'pending' | 'accepted' | 'declined' | 'revoked'; expires_at: string } | null
  /** Solo en los comunicados del servidor (`server.announcement`): su texto, en vez del que toque por tipo. */
  announcement?: { title: string; message: string } | null
  excerpt: string | null
  due_at: string | null
  read_at: string | null
  created_at: string
}

/** Importación de Trello (docs/importacion.md). */
export interface ImportPreview {
  name: string
  lists: number
  cards: number
  archived_cards: number
  checklists: number
  checklist_items: number
  comments: number
  attachments: number
  labels: number
  custom_fields: number
  members: { id: string; name: string; username: string; suggested_user_id: string | null }[]
}

export interface ImportResult {
  board_id: string
  /** Solo al importar la exportación de Aediles. */
  dependencies?: number
  lists: number
  labels: number
  custom_fields: number
  cards: number
  checklists: number
  checklist_items: number
  attachments: number
  comments: number
  members: number
  warnings: string[]
}

/** Formato que ha detectado la API en el fichero (docs/importacion.md). */
export type ImportSource = 'trello_json' | 'aediles_json' | 'csv'

export type ImportJob = Omit<S['ImportResource'], 'source' | 'preview' | 'result' | 'error'> & {
  source: ImportSource
  preview: ImportPreview | null
  result: ImportResult | null
  error: string | null
}

/**
 * Automatizaciones (docs/automatizaciones.md). Cada paso (disparador, condición o acción) es
 * un objeto con su `type` y sus parámetros, según el esquema cerrado de la API.
 */
export interface AutomationStep {
  type: string
  [param: string]: unknown
}

export type Automation = Omit<S['AutomationResource'], 'trigger' | 'conditions' | 'actions'> & {
  trigger: AutomationStep
  conditions: AutomationStep[]
  actions: AutomationStep[]
}

export type AutomationRun = S['AutomationRunResource']

/** Elemento del protocolo de sincronización y del evento de tiempo real «change». */
export interface ChangeItem {
  seq: number
  scope: { type: 'board' | 'workspace' | 'user'; id: string }
  entity: string
  id: string
  op: 'upsert' | 'delete' | 'purge'
  data?: Record<string, unknown>
  partial?: boolean
}

export interface Paginated<T> {
  data: T[]
  meta: { next_cursor: string | null; unread?: number }
}
