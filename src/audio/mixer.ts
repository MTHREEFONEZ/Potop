// Stół mikserski: wszystkie dźwięki gry powstają na żywo z szumu i prostych fal, więc nie ma plików do wczytania.

export interface Shape {
  /** Kiedy się zaczyna i jak długo wybrzmiewa, w sekundach. */
  at?: number
  long: number
  gain: number
  /** Ile sekund narasta. */
  attack?: number
  /** Częstotliwość na początku i na końcu. */
  from: number
  to?: number
  /** 0–1: ile dźwięku odbija się echem od murów. */
  echo?: number
}

export interface NoiseShape extends Shape {
  filter?: BiquadFilterType
  /** Im więcej, tym węższy i bardziej świszczący szum. */
  q?: number
}

export interface ToneShape extends Shape {
  wave?: OscillatorType
  /** Drżenie głosu: ile razy na sekundę i jak głęboko (w częstotliwości tonu). */
  shake?: readonly [rate: number, depth: number]
  /** Ton przepuszczony przez filtr dolnoprzepustowy brzmi głucho. */
  dull?: number
}

const SILENT = 0.0001

/** Szum biały, zawsze ten sam, więc wystarczy go policzyć raz. */
function noiseOf(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

/** Pogłos kamiennych korytarzy: gasnący szum, coraz głuchszy. */
function hallOf(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.9), ctx.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    let soft = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length
      soft += (Math.random() * 2 - 1 - soft) * (0.5 - 0.42 * t)
      data[i] = soft * (1 - t) ** 3.2
    }
  }
  return buffer
}

export class Mixer {
  readonly ctx: BaseAudioContext
  /** Głośność całego dźwięku, który właśnie powstaje. */
  level = 1
  private readonly noises: AudioBuffer
  private readonly master: GainNode
  private readonly dry: GainNode
  private readonly wet: GainNode

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx
    this.noises = noiseOf(ctx)
    this.master = ctx.createGain()
    this.dry = ctx.createGain()
    this.wet = ctx.createGain()
    // Gdy naraz dzieje się dużo, kompresor pilnuje, żeby nic nie trzeszczało.
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -14
    limit.ratio.value = 8
    limit.attack.value = 0.003
    const hall = ctx.createConvolver()
    hall.buffer = hallOf(ctx)
    this.dry.connect(limit)
    this.wet.connect(hall).connect(limit)
    limit.connect(this.master).connect(ctx.destination)
  }

  /** Głośność 0–1. Ucho słyszy logarytmicznie, więc suwak działa w kwadracie. */
  set volume(value: number) {
    this.master.gain.setTargetAtTime(value ** 2, this.ctx.currentTime, 0.03)
  }

  /** Obwiednia dźwięku: narasta, gaśnie i trafia na salę. */
  private shape(source: AudioNode, { at = 0, long, gain, attack = 0.004, echo = 0.25 }: Shape): number {
    const start = this.ctx.currentTime + at
    const envelope = this.ctx.createGain()
    envelope.gain.setValueAtTime(SILENT, start)
    envelope.gain.exponentialRampToValueAtTime(gain * this.level, start + Math.min(attack, long * 0.9))
    envelope.gain.exponentialRampToValueAtTime(SILENT, start + long)
    source.connect(envelope).connect(this.dry)
    if (echo > 0) {
      const send = this.ctx.createGain()
      send.gain.value = echo
      envelope.connect(send).connect(this.wet)
    }
    return start
  }

  noise(shape: NoiseShape): void {
    const { from, to = from, long, filter = 'bandpass', q = 0.8 } = shape
    const source = this.ctx.createBufferSource()
    source.buffer = this.noises
    source.loop = true
    const pass = this.ctx.createBiquadFilter()
    pass.type = filter
    pass.Q.value = q
    source.connect(pass)
    // Wąski filtr przepuszcza mało szumu, więc im węższe pasmo, tym mocniej trzeba go podbić.
    const lift = Math.max(1, Math.min(4.5, Math.sqrt((9000 * q) / Math.sqrt(from * to))))
    const start = this.shape(pass, { ...shape, gain: shape.gain * lift })
    pass.frequency.setValueAtTime(from, start)
    pass.frequency.exponentialRampToValueAtTime(to, start + long)
    source.start(start, Math.random() * 1.5)
    source.stop(start + long + 0.05)
  }

  tone(shape: ToneShape): void {
    const { from, to = from, long, wave = 'sine', shake, dull } = shape
    const source = this.ctx.createOscillator()
    source.type = wave
    let out: AudioNode = source
    if (dull !== undefined) {
      const pass = this.ctx.createBiquadFilter()
      pass.type = 'lowpass'
      pass.frequency.value = dull
      out = source.connect(pass)
    }
    const start = this.shape(out, shape)
    source.frequency.setValueAtTime(from, start)
    source.frequency.exponentialRampToValueAtTime(to, start + long)
    if (shake) {
      const wobble = this.ctx.createOscillator()
      const depth = this.ctx.createGain()
      wobble.frequency.value = shake[0]
      depth.gain.value = shake[1]
      wobble.connect(depth).connect(source.frequency)
      wobble.start(start)
      wobble.stop(start + long + 0.05)
    }
    source.start(start)
    source.stop(start + long + 0.05)
  }

  /** Szum, który nie milknie: wiatr nad kanionem albo oddech lochu. Zwraca pokrętło jego głośności. */
  drone(from: number, q: number, sway: readonly [rate: number, depth: number]): (gain: number) => void {
    const source = this.ctx.createBufferSource()
    source.buffer = this.noises
    source.loop = true
    source.playbackRate.value = 0.5
    const pass = this.ctx.createBiquadFilter()
    pass.type = 'bandpass'
    pass.frequency.value = from
    pass.Q.value = q
    const wobble = this.ctx.createOscillator()
    const depth = this.ctx.createGain()
    wobble.frequency.value = sway[0]
    depth.gain.value = sway[1]
    wobble.connect(depth).connect(pass.frequency)
    const level = this.ctx.createGain()
    level.gain.value = 0
    source.connect(pass).connect(level).connect(this.dry)
    source.start()
    wobble.start()
    return (gain) => level.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.7)
  }
}
