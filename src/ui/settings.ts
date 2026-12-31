import { useEffect, useState } from 'react'

/** Ustawienia gracza, w procentach: szybkość obracania kamery względem domyślnej i głośność. */
export interface Settings {
  mouse: number
  keys: number
  volume: number
}

export const DEFAULTS: Settings = { mouse: 100, keys: 100, volume: 70 }
const TURNING = { min: 20, max: 300, step: 10 } as const
export const LIMITS = { mouse: TURNING, keys: TURNING, volume: { min: 0, max: 100, step: 10 } } as const

/** Pod tą nazwą przeglądarka pamięta ustawienia na tym komputerze. */
const STORAGE_KEY = 'potop.ustawienia'

export function fit(name: keyof Settings, value: number): number {
  const { min, max, step } = LIMITS[name]
  return Math.max(min, Math.min(max, Math.round(value / step) * step))
}

function read(): Settings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    const valueOf = (name: keyof Settings): number => {
      const value = (saved as Partial<Record<string, unknown>> | null)?.[name]
      return typeof value === 'number' && Number.isFinite(value) ? fit(name, value) : DEFAULTS[name]
    }
    return { mouse: valueOf('mouse'), keys: valueOf('keys'), volume: valueOf('volume') }
  } catch {
    // Zapis jest uszkodzony albo przeglądarka go blokuje: gramy na domyślnych.
    return DEFAULTS
  }
}

/** Ustawienia wczytane z tego komputera; każda zmiana od razu się zapisuje. */
export function useSettings() {
  const [settings, setSettings] = useState(read)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // Bez zapisu ustawienia działają do zamknięcia karty.
    }
  }, [settings])
  return [settings, setSettings] as const
}
