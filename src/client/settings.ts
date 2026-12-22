import { limits } from '../protocol.js'

export interface Model { provider: string; model: string }
export interface Settings {
  enabled: boolean
  inline: boolean
  next: boolean
  model: Model | null
  delay: number
  context: number
  opacity: number
  showKey: boolean
}

export const storageKey = 'dsh-tabflow.v2'
const legacyKey = 'dsh-tabflow.v1'
export const defaults: Settings = {
  enabled: false, inline: false, next: true, model: null,
  delay: 350, context: 2, opacity: 0.47, showKey: true,
}

export function parseSettings(raw: string | null): Settings {
  const settings = { ...defaults }
  if (!raw) return settings
  try {
    const data = JSON.parse(raw)
    for (const key of ['enabled', 'inline', 'next', 'showKey'] as const) {
      if (typeof data[key] === 'boolean') settings[key] = data[key]
    }
    if ([200, 350, 600, 900].includes(data.delay)) settings.delay = data.delay
    if ([0, 2, 4].includes(data.context)) settings.context = data.context
    else if (data.context !== undefined) settings.context = 0
    if (data.opacity >= 0.3 && data.opacity <= 0.75 && typeof data.opacity === 'number') settings.opacity = data.opacity
    const route = data.model
    if (route != null) {
      if (![route.model, route.provider].every(v => typeof v === 'string' && v.trim() && v.length <= limits.model)) {
        return { ...defaults }
      }
      settings.model = { model: route.model, provider: route.provider }
    }
  } catch { return { ...defaults } }
  return settings
}

export function readSettings(): Settings {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved !== null) return parseSettings(saved)
    // v1 saved inline=true even when the user only touched the main switch.
    // Upgrade without granting permission to send drafts or expanding context.
    return { ...parseSettings(localStorage.getItem(legacyKey)), inline: false }
  } catch { return { ...defaults } }
}
