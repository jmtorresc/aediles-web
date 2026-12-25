import { describe, expect, it } from 'vitest'
import { mdiDevices, mdiRobotOutline } from '@mdi/js'
import { deviceIcon, deviceTitle } from './devices'

const t = (key: string) => ({
  'settings.platforms.mcp': 'Asistente (MCP)',
  'settings.platforms.desktop': 'Escritorio',
}[key] ?? key)

describe('deviceTitle', () => {
  it('nombra las sesiones del conector MCP como asistente, con el nombre de su cliente', () => {
    expect(deviceTitle({ platform: 'mcp', name: 'Claude' }, t)).toBe('Asistente (MCP) · Claude')
    expect(deviceTitle({ platform: 'mcp', name: null }, t)).toBe('Asistente (MCP)')
    expect(deviceIcon({ platform: 'mcp' })).toBe(mdiRobotOutline)
  })

  it('usa el nombre del dispositivo y, si no hay, la plataforma', () => {
    expect(deviceTitle({ platform: 'desktop', name: 'Portátil' }, t)).toBe('Portátil')
    expect(deviceTitle({ platform: 'desktop', name: null }, t)).toBe('Escritorio')
    expect(deviceTitle({ platform: 'tostadora', name: null }, t)).toBe('—')
    expect(deviceIcon({ platform: null })).toBe(mdiDevices)
  })
})
