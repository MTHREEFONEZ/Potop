import { useEffect, useRef } from 'react'

export function useMenuSound() {
  const audio = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    const click = new Audio('/button_click.mp3')
    click.preload = 'auto'
    audio.current = click
    return () => {
      click.pause()
      audio.current = null
    }
  }, [])

  return () => {
    const click = audio.current
    if (!click) return
    click.currentTime = 0
    void click.play().catch((error: DOMException) => {
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') console.warn(error)
    })
  }
}
