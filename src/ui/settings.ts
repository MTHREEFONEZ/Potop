import { useEffect, useState } from 'react'

/** Ustawienia gracza: szybkość obracania kamery w procentach wartości domyślnej. */
export interface Settings {
  mouse: number
  keys: number
}

export const DEFAULTS: Settings = { mouse: 100, keys: 100 }
export const LIMITS = { min: 20, max: 300, step: 10 } as const

/** Pod tą nazwą przeglądarka pamięta ustawienia na tym komputerze. */
const STORAGE_KEY = 'potop.ustawienia'

export const fit = (value: number): number =>
  Math.max(LIMITS.min, Math.min(LIMITS.max, Math.round(value / LIMITS.step) * LIMITS.step))

function read(): Settings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    const valueOf = (name: keyof Settings): number => {
      const value = (saved as Partial<Record<string, unknown>> | null)?.[name]
      return typeof value === 'number' && Number.isFinite(value) ? fit(value) : DEFAULTS[name]
    }
    return { mouse: valueOf('mouse'), keys: valueOf('keys') }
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
