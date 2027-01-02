import { useCallback, useEffect, useRef } from 'react'
import { isCombat, isFinisher, isIntro } from '../game/reducer.ts'
import type { GameState } from '../game/types.ts'
import { Mixer } from '../audio/mixer.ts'
import { changeCues, footOf, isLame, phaseCues, PRANK_SOUNDS, type Cue } from '../audio/score.ts'
import { perform, type SoundName } from '../audio/sounds.ts'
import { STRIDE, type Camera } from '../render/camera.ts'
import { flockNow, hauntOf, jumpNow, peekNow, pranksNow, PULSE, type Haunt } from '../render/haunting.ts'
import { hash2 } from '../render/spray.ts'

/** Ten sam dźwięk nie powtarza się szybciej niż co tyle sekund: dwa naraz byłyby tylko głośniejsze. */
const GAP = 0.03

interface Stage {
  ctx: AudioContext
  mixer: Mixer
  wind: (gain: number) => void
  cave: (gain: number) => void
  dirge: (gain: number) => void
}

/** Jak głośno gra groza Zebera: już wtedy, gdy krąży w murach, a na całego, gdy stoi obok. */
const DIRGE: Record<Haunt, number> = { none: 0, lurks: 0.07, roams: 0.18, near: 0.36 }
/** Jak często słychać go z daleka. */
const FAR_ODDS: Record<Haunt, number> = { none: 0, lurks: 0.3, roams: 0.55, near: 1 }

/** Scena dźwiękowa jest jedna na całą kartę. Przeglądarka pozwala ją otworzyć dopiero po pierwszym kliknięciu albo klawiszu. */
let stage: Stage | null = null
function openStage(): Stage {
  if (stage) return stage
  const ctx = new AudioContext()
  const mixer = new Mixer(ctx)
  stage = { ctx, mixer, wind: mixer.drone(420, 1.6, [0.11, 170]), cave: mixer.drone(95, 0.9, [0.07, 25]), dirge: mixer.dirge() }
  return stage
}

const last = new Map<SoundName, number>()
/** Gra dźwięk; zanim gracz pierwszy raz kliknie, panuje cisza. */
export function play(sound: SoundName): void {
  if (!stage || stage.ctx.state !== 'running') return
  const at = stage.ctx.currentTime
  if (at - (last.get(sound) ?? -1) < GAP) return
  last.set(sound, at)
  perform(stage.mixer, sound)
}

/** Dźwięki, na które przyjdzie pora w tym etapie. Gdy etap skończy się wcześniej, np. udanym unikiem, milkną razem z nim. */
let waiting: { sound: SoundName; at: number }[] = []
/** Dźwięk spóźniony o więcej sekund, np. gdy karta była w tle, już nie pasuje do obrazu. */
const LATE = 0.25
function playAll(cues: readonly Cue[]): void {
  for (const [sound, after] of cues) {
    if (after <= 0) play(sound)
    else if (stage) waiting.push({ sound, at: stage.ctx.currentTime + after / 1000 })
  }
}
function playDue(): void {
  if (!stage || waiting.length === 0) return
  const time = stage.ctx.currentTime
  const due = waiting.filter(({ at }) => at <= time)
  if (due.length === 0) return
  waiting = waiting.filter(({ at }) => at > time)
  for (const { sound, at } of due) if (time - at < LATE) play(sound)
}

/** Udźwiękowienie gry: słucha zmian stanu i kroków kamery. W pauzie wszystko zamiera razem z obrazem. */
export function useSounds(state: GameState, camera: Camera, paused: boolean, volume: number): () => void {
  const before = useRef(state)
  const now = useRef({ state, paused, volume })
  const clicking = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    now.current = { state, paused, volume }
  })

  // Klik jest z nagrania i działa także w pauzie, gdy reszta dźwięków stoi.
  useEffect(() => {
    clicking.current = new Audio('/button_click.mp3')
    clicking.current.preload = 'auto'
    return () => clicking.current?.pause()
  }, [])
  const click = useCallback(() => {
    const audio = clicking.current
    if (!audio) return
    audio.volume = (now.current.volume / 100) ** 2
    audio.currentTime = 0
    void audio.play().catch((error: DOMException) => {
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') console.warn(error)
    })
  }, [])

  useEffect(() => {
    if (!stage) return
    stage.mixer.volume = volume / 100
  }, [volume])

  useEffect(() => {
    if (!stage) return
    if (paused) void stage.ctx.suspend()
    else void stage.ctx.resume()
  }, [paused])

  // Szum tła: na skarpie wieje wiatr, a w lochu słychać głuchy oddech korytarzy.
  const outside = state.phase.name === 'title' || state.phase.name === 'plunge'
  const ambience = useCallback(() => {
    if (!stage) return
    stage.wind(now.current.state.phase.name === 'title' ? 0.16 : 0)
    stage.cave(now.current.state.phase.name === 'title' ? 0 : 0.2)
  }, [])
  useEffect(ambience, [ambience, outside, state.phase.name])

  useEffect(() => {
    const wake = () => {
      const { paused: still, volume: loud } = now.current
      const fresh = !stage
      const { ctx, mixer } = openStage()
      if (fresh) {
        mixer.volume = loud / 100
        ambience()
      }
      if (!still && ctx.state === 'suspended') void ctx.resume()
    }
    const press = (event: MouseEvent) => {
      const button = event.target instanceof Element ? event.target.closest('button') : null
      // Menu główne i okno pauzy klikają same, także z klawiatury.
      if (button && !button.closest('.title, .window--pause')) click()
    }
    const move = (event: KeyboardEvent) => {
      // Wybór wiersza w ustawieniach świata nie zmienia stanu gry, więc słychać go z klawiatury.
      if (now.current.state.phase.name === 'world' && !event.repeat && /^(Arrow|Key[WASD]$|Space)/.test(event.code)) play('tick')
    }
    window.addEventListener('pointerdown', wake, true)
    window.addEventListener('keydown', wake, true)
    window.addEventListener('keydown', move)
    window.addEventListener('click', press, true)
    return () => {
      window.removeEventListener('pointerdown', wake, true)
      window.removeEventListener('keydown', wake, true)
      window.removeEventListener('keydown', move)
      window.removeEventListener('click', press, true)
    }
  }, [ambience, click])

  useEffect(() => {
    const old = before.current
    before.current = state
    if (old === state) return
    const fresh = old.phaseId !== state.phaseId
    if (fresh) waiting = []
    playAll(changeCues(old, state))
    if (fresh) playAll(phaseCues(state))
  }, [state])

  // Stopa staje dwa razy na każde kołysanie głowy, dokładnie gdy obraz jest najniżej.
  useEffect(() => {
    let feet = Math.floor((camera.steps / STRIDE) * 2 + 0.5)
    let drips = 0
    const heard = { flock: -1, jump: -1, peek: -1, prank: -1, pulse: -1, dirge: -1 }
    /** Krzyki, drapanie, wrony i oddech zza progu: to samo, co akurat widać, a czasem tylko słychać. */
    const haunt = (seen: GameState) => {
      const time = camera.clock
      const level = isIntro(seen.phase) ? 'none' : hauntOf(seen)
      if (stage && heard.dirge !== DIRGE[level]) stage.dirge((heard.dirge = DIRGE[level]))
      if (level === 'none') return
      const flock = flockNow(seen, time)?.seed ?? -1
      if (flock !== heard.flock && (heard.flock = flock) >= 0) play('crows')
      const peek = peekNow(seen, time)?.seed ?? -1
      if (peek !== heard.peek && (heard.peek = peek) >= 0) play('whisper')
      const jump = jumpNow(seen, time)
      // Wrzask pada razem z obrazem: łeb ze stropu najpierw długo się zbliża.
      if (!jump) heard.jump = -1
      else if (jump.seed !== heard.jump && jump.t > (jump.kind === 'drop' ? 0.42 : jump.kind === 'claws' ? 0.17 : 0.04)) {
        heard.jump = jump.seed
        play('shriek')
        play(jump.kind === 'claws' ? 'claw' : jump.kind === 'dash' ? 'feathers' : 'doom')
      }
      const pulse = Math.floor(time / PULSE)
      if (pulse !== heard.pulse) {
        heard.pulse = pulse
        if (level === 'near') play('beat')
      }
      const { turn, mischief } = pranksNow(time)
      // W walce rytm wrzaskom nadają jej etapy.
      if (turn === heard.prank || isCombat(seen.phase) || isFinisher(seen.phase)) return
      heard.prank = turn
      if (hash2(turn, 443) >= FAR_ODDS[level]) return
      if (level !== 'near') play(mischief === 'claw' || mischief === 'still' ? 'farScratch' : 'farShriek')
      else if (PRANK_SOUNDS[mischief]) play(PRANK_SOUNDS[mischief])
    }
    let frame = requestAnimationFrame(function loop(time) {
      frame = requestAnimationFrame(loop)
      const { state: seen, paused: still } = now.current
      playDue()
      const next = Math.floor((camera.steps / STRIDE) * 2 + 0.5)
      if (next !== feet) {
        feet = next
        const { name } = seen.phase
        const foot = name === 'explore' || name === 'walk' ? footOf(seen) : null
        if (foot) play(foot)
        // Laska stuka razem ze sztywną nogą, czyli na co drugi krok.
        if (foot && feet % 2 === 0 && isLame(seen)) play('cane')
      }
      if (!still) haunt(seen)
      if (!still && time > drips) {
        if (drips > 0 && !isIntro(seen.phase)) play('drip')
        drips = time + 3500 + Math.random() * 9000
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [camera])

  return click
}
