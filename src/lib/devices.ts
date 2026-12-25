import { mdiCellphone, mdiDevices, mdiMonitor, mdiRobotOutline, mdiWeb } from '@mdi/js'
import type { Device } from '@/api/types'

type Translate = (key: string) => string

const ICONS: Record<string, string> = { web: mdiWeb, desktop: mdiMonitor, android: mdiCellphone, mcp: mdiRobotOutline }
const PLATFORMS = ['web', 'desktop', 'android', 'mcp']

/**
 * Nombre de una sesión en la lista de sesiones abiertas. Las del conector MCP (Claude y otros
 * asistentes) se dicen «Asistente (MCP)», con el nombre de su cliente, para que se vea qué
 * asistentes tienen acceso.
 */
export function deviceTitle(device: Pick<Device, 'name' | 'platform'>, t: Translate): string {
  const platform = device.platform && PLATFORMS.includes(device.platform) ? t(`settings.platforms.${device.platform}`) : null
  if (device.platform === 'mcp') return device.name ? `${platform} · ${device.name}` : platform!
  return device.name ?? platform ?? '—'
}

export function deviceIcon(device: Pick<Device, 'platform'>): string {
  return (device.platform && ICONS[device.platform]) || mdiDevices
}
