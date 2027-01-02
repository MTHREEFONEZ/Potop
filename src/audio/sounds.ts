import type { Mixer } from './mixer.ts'

// Każdy dźwięk to kilka krótkich warstw. `at` to opóźnienie w sekundach.

type Recipe = (m: Mixer, at: number) => void

/** Losowa odchyłka, żeby dwa kroki nigdy nie brzmiały tak samo. */
const vary = (value: number, by = 0.12): number => value * (1 + (Math.random() * 2 - 1) * by)

const blow = (m: Mixer, at: number, power = 1): void => {
  m.tone({ at, long: 0.2, from: 150, to: 45, gain: 0.7 * power })
  m.noise({ at, long: 0.12, from: 900, to: 250, gain: 0.5 * power })
}
const clink = (m: Mixer, at: number, pitch: number, gain: number, long = 0.35): void => {
  for (const [ratio, part] of [[1, 1], [2.76, 0.5], [5.4, 0.25]]) m.tone({ at, long: long * part + 0.05, from: vary(pitch, 0.02) * ratio, gain: gain * part, attack: 0.001, echo: 0.4 })
}
const bells = (m: Mixer, at: number, notes: readonly number[], gap: number, gain: number, long = 0.9): void =>
  notes.forEach((note, i) => {
    m.tone({ at: at + i * gap, long, from: note, gain, attack: 0.012, echo: 0.6 })
    m.tone({ at: at + i * gap, long: long * 0.5, from: note * 2.01, gain: gain * 0.3, attack: 0.008, echo: 0.6 })
  })
const growl = (m: Mixer, at: number, pitch: number, long: number, gain: number): void => {
  m.tone({ at, long, from: pitch * 1.25, to: pitch * 0.7, wave: 'sawtooth', dull: pitch * 9, shake: [27, pitch * 0.22], gain, attack: long * 0.18, echo: 0.5 })
  m.tone({ at, long, from: pitch * 0.63, to: pitch * 0.4, wave: 'square', dull: pitch * 5, shake: [19, pitch * 0.12], gain: gain * 0.6, attack: long * 0.25, echo: 0.5 })
  m.noise({ at, long, from: pitch * 8, to: pitch * 4, q: 1.4, gain: gain * 0.7, attack: long * 0.2, echo: 0.5 })
}
const rattle = (m: Mixer, at: number, count: number, gap: number, gain: number): void => {
  for (let i = 0; i < count; i++) {
    const when = at + i * vary(gap, 0.3)
    m.noise({ at: when, long: 0.04, from: vary(2300, 0.3), q: 5, gain, attack: 0.001, echo: 0.35 })
    m.tone({ at: when, long: 0.05, from: vary(760, 0.3), wave: 'triangle', gain: gain * 0.4, attack: 0.001, echo: 0.35 })
  }
}
const scrape = (m: Mixer, at: number, long: number, gain: number): void => {
  m.noise({ at, long, from: 420, to: 260, q: 1.6, gain, attack: long * 0.25 })
  m.noise({ at, long: long * 0.8, from: 1900, to: 1200, q: 3, gain: gain * 0.35, attack: long * 0.3 })
}

/** Wrzask Zebera: kilka rozstrojonych głosów, które załamują się w chrypę. `far` – słychać tylko echo. */
const shriek = (m: Mixer, at: number, gain: number, far: boolean): void => {
  const pitch = vary(far ? 690 : 820, 0.14)
  const [dull, echo] = far ? [1300, 1] : [4200, 0.7]
  for (const [ratio, rate] of [[1, 31], [1.06, 37], [1.49, 23]]) {
    m.tone({ at, long: 0.5, from: pitch * ratio * 0.6, to: pitch * ratio * 1.5, wave: 'sawtooth', dull, shake: [rate, pitch * 0.2], gain: gain * 0.3, attack: 0.12, echo })
    m.tone({ at: at + 0.38, long: 1.1, from: pitch * ratio * 1.45, to: pitch * ratio * 0.55, wave: 'sawtooth', dull, shake: [rate * 1.4, pitch * 0.34], gain: gain * 0.34, attack: 0.05, echo })
  }
  m.noise({ at: at + 0.1, long: 1.3, from: far ? 1200 : 3000, to: 700, q: 1.1, gain: gain * 0.5, attack: 0.25, echo })
}
/** Pazury ciągnięte po kamieniu. */
const scratch = (m: Mixer, at: number, gain: number, far: boolean): void => {
  const echo = far ? 1 : 0.4
  for (let i = 0; i < 5; i++) {
    const when = at + i * vary(0.36, 0.2)
    for (const pitch of far ? [1100, 1500] : [1900, 2700, 3900]) m.noise({ at: when + Math.random() * 0.03, long: vary(0.28, 0.2), from: vary(pitch, 0.1), to: pitch * 0.72, q: 9, gain: gain * 0.5, attack: 0.07, echo })
    m.noise({ at: when, long: 0.25, from: 520, to: 300, q: 1.5, gain: gain * 0.5, attack: 0.05, echo })
  }
}
/** Mokre ciało: chlupnięcie i kapanie. */
const wet = (m: Mixer, at: number, gain: number): void => {
  m.noise({ at, long: 0.24, from: 900, to: 190, filter: 'lowpass', gain: gain * 0.9, attack: 0.01 })
  for (let i = 0; i < 6; i++) m.tone({ at: at + 0.03 + i * vary(0.045, 0.5), long: 0.07, from: vary(300, 0.4), to: vary(120, 0.3), gain: gain * 0.4, attack: 0.006, echo: 0.3 })
}
const chirp = (m: Mixer, at: number, from: number, to: number, long: number, gain: number): void => m.tone({ at, long, from: vary(from, 0.06), to: vary(to, 0.06), wave: 'triangle', shake: [70, 190], gain, attack: 0.006, echo: 0.3 })

export const SOUNDS = {
  // ---------- Okna ----------
  tick: (m, at) => {
    m.noise({ at, long: 0.035, from: 1700, q: 3, gain: 0.28, attack: 0.001, echo: 0.1 })
    m.tone({ at, long: 0.05, from: 420, to: 260, wave: 'triangle', gain: 0.16, attack: 0.001, echo: 0.1 })
  },
  refuse: (m, at) => {
    m.tone({ at, long: 0.13, from: 150, to: 120, wave: 'triangle', gain: 0.4 })
    m.tone({ at: at + 0.11, long: 0.18, from: 112, to: 88, wave: 'triangle', gain: 0.4 })
  },
  parchment: (m, at) => {
    for (let i = 0; i < 5; i++) m.noise({ at: at + i * 0.045, long: vary(0.08, 0.4), from: vary(3600, 0.3), q: 1.2, gain: vary(0.16, 0.4), attack: 0.01, echo: 0.1 })
  },
  scribble: (m, at) => m.noise({ at, long: 0.07, from: vary(2900, 0.25), q: 2.2, gain: vary(0.13, 0.3), attack: 0.015, echo: 0.1 }),
  turn: (m, at) => bells(m, at, [147, 220], 0.16, 0.2, 1.3),

  // ---------- Ruch ----------
  step: (m, at) => {
    m.tone({ at, long: 0.09, from: vary(105), to: 55, gain: 0.42 })
    m.noise({ at, long: 0.06, from: vary(680), to: 300, gain: 0.32, attack: 0.002, echo: 0.35 })
    m.noise({ at: at + 0.035, long: 0.07, from: vary(2400), q: 1.5, gain: 0.07, attack: 0.02, echo: 0.35 })
  },
  paw: (m, at) => {
    m.tone({ at, long: 0.14, from: vary(82), to: 38, gain: 0.7 })
    m.noise({ at: at + 0.015, long: 0.05, from: vary(2800), q: 4, gain: 0.16, attack: 0.002 })
  },
  crawl: (m, at) => scrape(m, at, 0.34, 0.24),
  body: (m, at) => {
    blow(m, at, 0.9)
    m.noise({ at: at + 0.04, long: 0.3, from: 500, to: 160, gain: 0.25, attack: 0.03 })
  },
  cloth: (m, at) => m.noise({ at, long: 0.3, from: 700, to: 1500, q: 0.7, gain: 0.14, attack: 0.1 }),

  // ---------- Loch ----------
  stone: (m, at) => scrape(m, at, 0.24, 0.32),
  slab: (m, at) => {
    scrape(m, at, 0.3, 0.3)
    blow(m, at + 0.24, 1)
    m.noise({ at: at + 0.25, long: 0.7, from: 300, to: 90, gain: 0.3, attack: 0.02, echo: 0.7 })
  },
  /** Mrok rozstępuje się: głęboki wdech, a potem jasny powiew i nikły dzwon. */
  reveal: (m, at) => {
    m.noise({ at, long: 0.75, from: 160, to: 620, q: 1.2, gain: 0.34, attack: 0.6, echo: 0.6 })
    m.tone({ at, long: 0.9, from: 55, to: 82, gain: 0.34, attack: 0.6, echo: 0.3 })
    m.noise({ at: at + 0.62, long: 1.1, from: 2600, to: 500, q: 0.9, gain: 0.2, attack: 0.08, echo: 0.8 })
    bells(m, at + 0.66, [294, 440], 0.12, 0.08, 1.5)
  },
  ghostWall: (m, at) => m.noise({ at, long: 1.1, from: 420, to: 1300, q: 5, gain: 0.3, attack: 0.5, echo: 0.9 }),
  wind: (m, at) => {
    m.noise({ at, long: 2.1, from: 340, to: 760, q: 3.2, gain: 0.5, attack: 0.8, echo: 0.5 })
    m.noise({ at, long: 1.9, from: 900, to: 500, q: 1, gain: 0.18, attack: 0.9, echo: 0.5 })
  },
  snuff: (m, at) => m.noise({ at, long: 0.45, from: 3800, to: 900, q: 0.8, gain: 0.2, attack: 0.02 }),
  flame: (m, at) => {
    m.noise({ at, long: 0.6, from: 480, to: 1500, q: 0.7, gain: 0.36, attack: 0.08 })
    for (let i = 0; i < 6; i++) m.noise({ at: at + 0.15 + i * vary(0.09, 0.5), long: 0.025, from: vary(3200, 0.4), q: 3, gain: 0.16, attack: 0.001 })
  },
  // Spawarka: brzęczący łuk i sypiące się iskry.
  weld: (m, at) => {
    m.tone({ at, long: 0.34, from: 100, to: 104, wave: 'sawtooth', gain: 0.1, attack: 0.01 })
    m.noise({ at, long: 0.34, from: 5200, to: 4300, q: 1.2, gain: 0.2, attack: 0.004 })
    for (let i = 0; i < 8; i++) m.noise({ at: at + i * vary(0.045, 0.6), long: 0.018, from: vary(6400, 0.4), q: 4, gain: 0.2, attack: 0.001 })
  },
  // Krótkie, niskie szczeknięcie.
  bark: (m, at) => {
    m.tone({ at, long: 0.13, from: vary(330, 0.12), to: 150, wave: 'sawtooth', gain: 0.16, attack: 0.008, echo: 0.3 })
    m.noise({ at, long: 0.11, from: 900, to: 420, q: 1.4, gain: 0.26, attack: 0.006, echo: 0.3 })
  },
  water: (m, at) => {
    for (let i = 0; i < 6; i++) m.tone({ at: at + i * vary(0.08, 0.5), long: 0.1, from: vary(480, 0.35), to: vary(980, 0.3), gain: 0.14, attack: 0.01, echo: 0.5 })
    m.noise({ at, long: 0.5, from: 1300, to: 800, gain: 0.12, attack: 0.06, echo: 0.4 })
  },
  drip: (m, at) => {
    const pitch = vary(1050, 0.3)
    m.tone({ at, long: 0.09, from: pitch, to: pitch * 1.6, gain: 0.05, attack: 0.002, echo: 1 })
  },
  portal: (m, at) => {
    m.tone({ at, long: 1, from: 90, to: 520, wave: 'triangle', shake: [9, 26], gain: 0.3, attack: 0.5, echo: 0.8 })
    m.noise({ at, long: 1, from: 300, to: 3200, q: 3, gain: 0.3, attack: 0.7, echo: 0.8 })
  },
  portalOut: (m, at) => {
    m.tone({ at, long: 0.8, from: 520, to: 80, wave: 'triangle', shake: [9, 26], gain: 0.3, attack: 0.02, echo: 0.8 })
    m.noise({ at, long: 0.7, from: 2800, to: 260, q: 2, gain: 0.32, attack: 0.02, echo: 0.8 })
  },

  // ---------- Rzeczy ----------
  metal: (m, at) => clink(m, at, 1250, 0.17),
  keys: (m, at) => [0, 0.07, 0.15].forEach((late, i) => clink(m, at + late, 2100 + i * 340, 0.1, 0.2)),
  lock: (m, at) => {
    clink(m, at, 900, 0.12, 0.12)
    m.noise({ at: at + 0.22, long: 0.05, from: 1500, q: 3, gain: 0.5, attack: 0.001 })
    m.tone({ at: at + 0.23, long: 0.12, from: 190, to: 90, gain: 0.45 })
  },
  chest: (m, at) => {
    m.tone({ at, long: 0.75, from: 95, to: 190, wave: 'sawtooth', dull: 900, shake: [13, 24], gain: 0.17, attack: 0.15 })
    m.noise({ at, long: 0.7, from: 700, to: 1300, q: 6, gain: 0.2, attack: 0.2 })
    blow(m, at + 0.72, 0.7)
    bells(m, at + 0.85, [392, 523, 659], 0.09, 0.12)
  },
  /** Skarb bossa i ogłoszenie zwycięzcy. */
  fanfare: (m, at) => {
    bells(m, at, [392, 523, 659, 784], 0.13, 0.14)
    bells(m, at + 0.62, [523, 659, 784, 1047], 0.05, 0.13, 1.6)
  },
  stow: (m, at) => m.noise({ at, long: 0.2, from: 900, to: 420, q: 0.8, gain: 0.26, attack: 0.04 }),

  // ---------- Walka ----------
  dice: (m, at) => {
    for (let i = 0; i < 7; i++) {
      const when = at + 0.72 * (1 - (1 - i / 7) ** 1.7)
      m.noise({ at: when, long: 0.035, from: vary(1900, 0.25), q: 2.5, gain: 0.5 - i * 0.045, attack: 0.001 })
      m.tone({ at: when, long: 0.05, from: vary(520, 0.2), wave: 'triangle', gain: 0.2 - i * 0.015, attack: 0.001 })
    }
  },
  swing: (m, at) => m.noise({ at, long: 0.26, from: 600, to: 2600, q: 1.8, gain: 0.45, attack: 0.15, echo: 0.2 }),
  slash: (m, at) => {
    m.noise({ at, long: 0.16, from: 3400, to: 700, q: 0.8, gain: 0.55, attack: 0.002 })
    clink(m, at, 1700, 0.12, 0.3)
    blow(m, at + 0.015, 0.8)
  },
  miss: (m, at) => m.noise({ at, long: 0.32, from: 1600, to: 420, q: 1.6, gain: 0.3, attack: 0.05 }),
  hurt: (m, at) => {
    blow(m, at, 1.1)
    m.tone({ at: at + 0.04, long: 0.34, from: 190, to: 105, wave: 'sawtooth', dull: 750, gain: 0.26, attack: 0.03 })
  },
  beat: (m, at) => {
    m.tone({ at, long: 0.14, from: 72, to: 42, gain: 0.75, echo: 0.1 })
    m.tone({ at: at + 0.17, long: 0.16, from: 60, to: 38, gain: 0.5, echo: 0.1 })
  },
  dodge: (m, at) => {
    m.noise({ at, long: 0.24, from: 700, to: 2400, q: 1.2, gain: 0.34, attack: 0.08 })
    m.tone({ at: at + 0.05, long: 0.25, from: 587, gain: 0.12, attack: 0.005, echo: 0.4 })
  },
  key: (m, at) => m.tone({ at, long: 0.07, from: 660, wave: 'triangle', gain: 0.2, attack: 0.002, echo: 0.1 }),
  rat: (m, at) => [0, 0.13, 0.22].forEach((late) => m.tone({ at: at + late, long: 0.1, from: vary(1900, 0.1), to: 2700, wave: 'sawtooth', dull: 4200, shake: [48, 260], gain: 0.13, attack: 0.015 })),
  bones: (m, at) => {
    rattle(m, at, 9, 0.06, 0.34)
    m.noise({ at: at + 0.1, long: 0.8, from: 500, to: 280, q: 3, gain: 0.22, attack: 0.25, echo: 0.7 })
  },
  imp: (m, at) => growl(m, at, 105, 0.8, 0.26),
  licho: (m, at) => {
    m.tone({ at, long: 1.2, from: 310, to: 205, wave: 'triangle', shake: [6, 24], gain: 0.22, attack: 0.4, echo: 0.9 })
    m.noise({ at, long: 1.2, from: 1700, to: 700, q: 5, gain: 0.3, attack: 0.4, echo: 0.9 })
  },
  vampire: (m, at) => {
    m.noise({ at, long: 0.9, from: 5200, to: 2200, q: 1.1, gain: 0.26, attack: 0.12, echo: 0.6 })
    growl(m, at + 0.05, 78, 0.8, 0.17)
  },
  /** Utopiec: bulgot spod wody, który przechodzi w ryk. */
  drowned: (m, at) => {
    for (let i = 0; i < 7; i++) m.tone({ at: at + i * vary(0.07, 0.4), long: 0.12, from: vary(120, 0.3), to: vary(330, 0.3), gain: 0.2, attack: 0.01, echo: 0.5 })
    growl(m, at + 0.18, 64, 0.95, 0.26)
    m.noise({ at: at + 0.2, long: 0.8, from: 700, to: 260, q: 2, gain: 0.24, attack: 0.15, echo: 0.6 })
  },
  splash: (m, at) => {
    m.noise({ at, long: 0.75, from: 2600, to: 420, gain: 0.5, attack: 0.02, echo: 0.5 })
    m.noise({ at: at + 0.04, long: 0.3, from: 500, to: 140, filter: 'lowpass', gain: 0.6, attack: 0.01 })
    for (let i = 0; i < 7; i++) m.tone({ at: at + 0.3 + i * vary(0.09, 0.5), long: 0.08, from: vary(700, 0.4), to: vary(1300, 0.3), gain: 0.07, attack: 0.005, echo: 0.7 })
  },
  // Wrona wielkości konia: trzy chrapliwe skrzeknięcia, a pod nimi głuchy pomruk.
  caw: (m, at) => {
    for (const [i, late] of [0, 0.3, 0.52].entries()) {
      const pitch = vary(430 - i * 45, 0.05)
      m.tone({ at: at + late, long: 0.27, from: pitch, to: pitch * 0.68, wave: 'sawtooth', dull: 2100, shake: [58, 120], gain: 0.2, attack: 0.02, echo: 0.6 })
      m.noise({ at: at + late, long: 0.25, from: 1700, to: 900, q: 1.6, gain: 0.34, attack: 0.02, echo: 0.6 })
    }
    growl(m, at, 62, 0.9, 0.2)
  },
  /** Pióra sunące po kamieniu: skrzydła zamykają wyjścia. */
  feathers: (m, at) => {
    for (let i = 0; i < 8; i++) m.noise({ at: at + i * 0.09, long: 0.2, from: vary(2100, 0.3), to: 900, q: 0.9, gain: 0.2, attack: 0.05, echo: 0.3 })
    blow(m, at + 0.78, 0.7)
  },
  slain: (m, at) => {
    blow(m, at, 0.9)
    m.tone({ at, long: 0.9, from: 170, to: 38, wave: 'sawtooth', dull: 600, gain: 0.26, attack: 0.03, echo: 0.7 })
    bells(m, at + 0.45, [220, 277, 330], 0.1, 0.1, 1.1)
  },

  // ---------- Zaklęcia ----------
  burn: (m, at) => {
    m.noise({ at, long: 0.8, from: 700, to: 2400, q: 0.7, gain: 0.32, attack: 0.3 })
    for (let i = 0; i < 9; i++) m.noise({ at: at + i * vary(0.08, 0.5), long: 0.02, from: vary(3800, 0.4), q: 3, gain: 0.18, attack: 0.001 })
  },
  castPain: (m, at) => {
    m.tone({ at, long: 0.75, from: 130, to: 760, wave: 'sawtooth', dull: 1800, shake: [31, 60], gain: 0.22, attack: 0.5, echo: 0.5 })
    m.noise({ at, long: 0.75, from: 500, to: 3600, q: 2.4, gain: 0.32, attack: 0.55, echo: 0.5 })
  },
  castDeath: (m, at) => {
    m.tone({ at, long: 1, from: 98, to: 49, wave: 'sawtooth', dull: 520, shake: [5, 5], gain: 0.4, attack: 0.4, echo: 0.8 })
    m.tone({ at, long: 1, from: 104, to: 52, wave: 'sawtooth', dull: 520, gain: 0.3, attack: 0.4, echo: 0.8 })
    m.noise({ at, long: 1, from: 2600, to: 380, q: 6, gain: 0.3, attack: 0.4, echo: 0.9 })
  },
  strike: (m, at) => {
    blow(m, at, 1.2)
    m.noise({ at, long: 0.9, from: 2600, to: 180, q: 0.7, gain: 0.5, attack: 0.004, echo: 0.8 })
    m.tone({ at, long: 0.7, from: 420, to: 58, wave: 'square', dull: 1300, shake: [38, 70], gain: 0.2, echo: 0.6 })
  },
  curse: (m, at) => {
    m.tone({ at, long: 1.4, from: 82, to: 58, wave: 'sawtooth', dull: 480, shake: [7, 5], gain: 0.42, attack: 0.1, echo: 0.8 })
    m.tone({ at, long: 1.3, from: 116, to: 77, wave: 'triangle', shake: [6, 8], gain: 0.3, attack: 0.2, echo: 0.8 })
    m.noise({ at, long: 1.2, from: 900, to: 300, q: 6, gain: 0.3, attack: 0.3, echo: 0.9 })
  },
  heal: (m, at) => bells(m, at, [392, 494, 587, 784], 0.12, 0.15, 1.2),
  light: (m, at) => {
    m.noise({ at, long: 0.9, from: 900, to: 4200, q: 1, gain: 0.2, attack: 0.25, echo: 0.8 })
    bells(m, at + 0.18, [523, 659, 880], 0.07, 0.13, 1.2)
  },
  nail: (m, at) => {
    clink(m, at, 820, 0.3, 0.4)
    blow(m, at, 1)
    m.noise({ at: at + 0.01, long: 0.12, from: 480, to: 200, q: 2, gain: 0.5 })
  },
  /** Czas biegnie wstecz: coraz szybsze tykanie i wsysany szum. */
  rewind: (m, at) => {
    m.noise({ at, long: 1.4, from: 300, to: 4200, q: 1.4, gain: 0.3, attack: 1.25, echo: 0.6 })
    for (let i = 0; i < 16; i++) m.tone({ at: at + 1.35 * (i / 16) ** 0.65, long: 0.04, from: i % 2 ? 1900 : 1400, wave: 'triangle', gain: 0.12, attack: 0.001, echo: 0.4 })
  },

  // ---------- Bestia, nietoperz i zjawy ----------
  bonesCrack: (m, at) => rattle(m, at, 8, 0.21, 0.6),
  roar: (m, at) => {
    growl(m, at, 88, 1.5, 0.42)
    growl(m, at + 0.05, 58, 1.4, 0.34)
  },
  claw: (m, at) => {
    ;[0, 0.03, 0.06].forEach((late) => m.noise({ at: at + late, long: 0.14, from: vary(2600), to: 600, q: 1.2, gain: 0.4, attack: 0.002 }))
    blow(m, at + 0.03, 1)
  },
  smoke: (m, at) => {
    m.noise({ at, long: 0.9, from: 1200, to: 180, q: 0.6, gain: 0.5, attack: 0.02, echo: 0.6 })
    m.tone({ at, long: 0.5, from: 130, to: 48, gain: 0.45, attack: 0.01 })
  },
  flap: (m, at) => {
    m.noise({ at, long: 0.13, from: 420, to: 820, q: 0.9, gain: 0.36, attack: 0.05 })
    m.noise({ at: at + 0.17, long: 0.15, from: 620, to: 320, q: 0.9, gain: 0.26, attack: 0.05 })
  },
  dread: (m, at) => {
    m.tone({ at, long: 1.6, from: 466, to: 494, wave: 'triangle', shake: [5, 7], gain: 0.1, attack: 1.2, echo: 0.9 })
    m.tone({ at, long: 1.6, from: 440, to: 415, wave: 'triangle', shake: [6, 7], gain: 0.1, attack: 1.2, echo: 0.9 })
  },
  scream: (m, at) => {
    m.tone({ at, long: 1, from: 620, to: 1180, wave: 'sawtooth', dull: 3200, shake: [23, 130], gain: 0.24, attack: 0.05, echo: 0.7 })
    m.tone({ at, long: 1, from: 655, to: 1090, wave: 'sawtooth', dull: 3200, shake: [29, 110], gain: 0.2, attack: 0.05, echo: 0.7 })
    m.noise({ at, long: 0.9, from: 2400, to: 1200, q: 1, gain: 0.36, attack: 0.03, echo: 0.7 })
  },
  vanish: (m, at) => m.noise({ at, long: 1.2, from: 2400, to: 260, q: 2, gain: 0.3, attack: 0.05, echo: 0.9 }),

  // ---------- Papug ----------
  /** Papużka falista: szybkie terkotanie, a między nim ostre ćwierknięcia. */
  chirp: (m, at) => {
    for (let i = 0; i < 9; i++) chirp(m, at + i * 0.062, i % 3 ? 2900 : 3700, i % 2 ? 3900 : 2500, 0.055, 0.15)
    chirp(m, at + 0.62, 2400, 4300, 0.13, 0.17)
    chirp(m, at + 0.8, 4200, 2700, 0.11, 0.14)
  },
  /** Skałka trzaska, a potem huk toczy się korytarzami. */
  shot: (m, at) => {
    m.noise({ at, long: 0.05, from: 4200, q: 2, gain: 0.4, attack: 0.001 })
    m.noise({ at, long: 0.13, from: 5200, to: 900, q: 0.4, gain: 1.1, attack: 0.001, echo: 0.9 })
    m.noise({ at: at + 0.01, long: 0.7, from: 900, to: 90, filter: 'lowpass', gain: 1, attack: 0.002, echo: 0.9 })
    m.tone({ at, long: 0.35, from: 170, to: 34, gain: 1, attack: 0.001 })
  },

  // ---------- Wernyhora ----------
  /** Róg: niski ton, który wspina się o kwintę i długo wraca z korytarzy. */
  horn: (m, at) => {
    for (const [late, long, note] of [[0, 0.5, 147], [0.45, 1.1, 220]] as const) {
      for (const [ratio, part] of [[1, 1], [2, 0.5], [3, 0.3], [1.005, 0.7]]) m.tone({ at: at + late, long, from: note * ratio * 0.97, to: note * ratio, wave: 'sawtooth', dull: 900 + late * 900, shake: [5, 2.5], gain: 0.2 * part, attack: 0.09, echo: 1 })
      m.noise({ at: at + late, long, from: 420, q: 2, gain: 0.08, attack: 0.1, echo: 0.8 })
    }
  },
  gallop: (m, at) => {
    m.tone({ at, long: 0.1, from: vary(92), to: 44, gain: 0.6 })
    for (const late of [0.012, 0.03]) m.noise({ at: at + late, long: 0.03, from: vary(2600, 0.2), q: 4, gain: 0.2, attack: 0.001, echo: 0.4 })
  },
  /** Zeberka: nosowe trąbienie, jak z zabawkowej trąbki, tylko że wielkości konia. */
  finch: (m, at) => {
    for (const late of [0, 0.13, 0.25, 0.44]) {
      const pitch = vary(late === 0.44 ? 560 : 690, 0.06)
      for (const ratio of [1, 2.02, 3.01]) m.tone({ at: at + late, long: 0.1, from: pitch * ratio * 1.1, to: pitch * ratio * 0.86, wave: 'square', dull: 2600, shake: [40, 30], gain: 0.07 / ratio + 0.03, attack: 0.008, echo: 0.5 })
    }
  },
  caveIn: (m, at) => {
    m.noise({ at, long: 1.8, from: 700, to: 80, filter: 'lowpass', gain: 1, attack: 0.05, echo: 0.6 })
    m.tone({ at, long: 1.2, from: 70, to: 28, gain: 0.8, attack: 0.02 })
    for (let i = 0; i < 11; i++) blow(m, at + 0.05 + i * vary(0.11, 0.5), vary(0.5, 0.5))
  },
  pick: (m, at) => {
    clink(m, at, 1500, 0.24, 0.3)
    m.noise({ at, long: 0.14, from: 2600, to: 500, q: 1, gain: 0.5, attack: 0.001, echo: 0.4 })
    rattle(m, at + 0.06, 4, 0.05, 0.3)
  },

  // ---------- Wykończeniówki ----------
  /** Świat gaśnie: uderzenie w głębi i cisza, w której coś brzęczy. */
  /** Głos spod ziemi: „fa-ta-li-ty", cztery charczące sylaby i uderzenie dzwonu. */
  fatality: (m, at) => {
    blow(m, at, 1.4)
    for (const [late, long, pitch, mouth] of [[0.02, 0.3, 92, 820], [0.36, 0.34, 86, 1150], [0.74, 0.26, 80, 420], [1.02, 0.75, 66, 380]] as const) {
      m.noise({ at: at + late, long: 0.07, from: 3600, to: 1800, q: 1, gain: 0.3, attack: 0.004, echo: 0.6 })
      m.tone({ at: at + late, long, from: pitch * 1.1, to: pitch * 0.82, wave: 'sawtooth', dull: mouth * 1.5, shake: [33, pitch * 0.16], gain: 0.44, attack: 0.03, echo: 0.7 })
      m.noise({ at: at + late, long, from: mouth, to: mouth * 0.8, q: 5, gain: 0.5, attack: 0.03, echo: 0.7 })
      growl(m, at + late, pitch * 0.5, long, 0.2)
    }
    bells(m, at, [55, 82.4], 0.02, 0.26, 2.6)
  },
  /** Kłódka zatrzaskuje się na ofierze. */
  padlock: (m, at) => {
    clink(m, at, 520, 0.22, 0.4)
    blow(m, at + 0.02, 0.5)
    clink(m, at + 0.16, 310, 0.3, 0.7)
  },
  /** Krasnal chichocze pod nosem. */
  giggle: (m, at) => {
    for (let i = 0; i < 5; i++) m.tone({ at: at + i * 0.12, long: 0.1, from: vary(430 - i * 18, 0.06), to: vary(330 - i * 14, 0.06), wave: 'triangle', gain: 0.24, attack: 0.012, echo: 0.3 })
  },
  doom: (m, at) => {
    m.tone({ at, long: 2, from: 74, to: 24, gain: 1, attack: 0.01, echo: 0.6 })
    m.noise({ at, long: 1.6, from: 800, to: 60, filter: 'lowpass', gain: 0.5, attack: 0.02, echo: 0.9 })
    m.tone({ at: at + 0.15, long: 1.7, from: 2950, to: 2800, gain: 0.05, attack: 0.3, echo: 0.9 })
  },
  crunch: (m, at) => {
    blow(m, at, 1.5)
    rattle(m, at + 0.02, 5, 0.03, 0.55)
    m.noise({ at, long: 0.3, from: 2200, to: 200, q: 0.5, gain: 0.5, attack: 0.002, echo: 0.6 })
    wet(m, at + 0.05, 0.5)
  },
  tear: (m, at) => {
    for (let i = 0; i < 6; i++) m.noise({ at: at + i * 0.03, long: 0.05, from: vary(1500, 0.4), q: 1, gain: 0.4, attack: 0.003 })
    rattle(m, at + 0.1, 4, 0.03, 0.6)
    wet(m, at + 0.14, 1)
    blow(m, at + 0.14, 1)
  },
  burst: (m, at) => {
    m.tone({ at, long: 0.9, from: 120, to: 26, gain: 1, attack: 0.002, echo: 0.5 })
    m.noise({ at, long: 0.9, from: 2600, to: 120, q: 0.5, gain: 0.9, attack: 0.002, echo: 0.8 })
    for (const late of [0, 0.09, 0.2, 0.36, 0.55]) wet(m, at + late, vary(0.9 - late, 0.2))
    rattle(m, at + 0.15, 12, 0.07, 0.45)
  },
  splat: (m, at) => wet(m, at, vary(0.55, 0.3)),

  // ---------- Zeber ----------
  shriek: (m, at) => shriek(m, at, 0.6, false),
  farShriek: (m, at) => shriek(m, at, 0.2, true),
  scratch: (m, at) => scratch(m, at, 0.34, false),
  farScratch: (m, at) => scratch(m, at, 0.15, true),
  /** Drgawki: stukot kości i urywany charkot. */
  twitch: (m, at) => {
    rattle(m, at, 14, 0.07, 0.34)
    for (const late of [0, 0.34, 0.5, 0.86]) growl(m, at + late, vary(74, 0.2), 0.2, 0.3)
  },
  gurgle: (m, at) => {
    for (let i = 0; i < 9; i++) {
      wet(m, at + i * 0.17, vary(0.4, 0.3))
      m.tone({ at: at + i * 0.17, long: 0.13, from: vary(95, 0.2), to: vary(210, 0.2), wave: 'triangle', gain: 0.3, attack: 0.03, echo: 0.5 })
    }
    growl(m, at + 1.5, 58, 0.9, 0.3)
  },
  /** Coś oddycha tuż za progiem. */
  whisper: (m, at) => {
    m.noise({ at, long: 1.5, from: 1500, to: 2600, q: 4, gain: 0.13, attack: 0.9, echo: 0.9 })
    m.noise({ at: at + 1.5, long: 1.7, from: 2100, to: 800, q: 4, gain: 0.15, attack: 0.3, echo: 0.9 })
    m.tone({ at: at + 0.2, long: 2.6, from: 622, to: 587, shake: [5, 9], gain: 0.045, attack: 1.6, echo: 1 })
  },
  /** Stado wron nadlatuje, mija gracza i cichnie. */
  crows: (m, at) => {
    for (let i = 0; i < 16; i++) {
      const loud = Math.sin(((i + 1) / 17) * Math.PI)
      m.noise({ at: at + i * 0.11, long: 0.1, from: vary(700, 0.3), to: 380, q: 0.9, gain: 0.34 * loud, attack: 0.03, echo: 0.5 })
      if (i % 2) continue
      const pitch = vary(620, 0.2)
      m.tone({ at: at + i * 0.11, long: 0.19, from: pitch, to: pitch * 0.72, wave: 'sawtooth', dull: 2600, shake: [66, 150], gain: 0.16 * loud, attack: 0.015, echo: 0.7 })
      m.noise({ at: at + i * 0.11, long: 0.17, from: 2100, to: 1200, q: 1.8, gain: 0.2 * loud, attack: 0.015, echo: 0.7 })
    }
  },
  /** Okuta laska Łowcy. */
  cane: (m, at) => {
    m.noise({ at, long: 0.03, from: 2500, q: 4, gain: 0.3, attack: 0.001, echo: 0.5 })
    m.tone({ at, long: 0.08, from: vary(520, 0.05), to: 300, wave: 'triangle', gain: 0.22, attack: 0.001, echo: 0.5 })
  },

  // ---------- Przed grą ----------
  quake: (m, at) => {
    m.noise({ at, long: 1.5, from: 60, to: 130, filter: 'lowpass', gain: 1.1, attack: 0.9, echo: 0.2 })
    for (let i = 0; i < 9; i++) m.noise({ at: at + 0.25 + i * vary(0.1, 0.5), long: 0.07, from: vary(900, 0.5), q: 1.6, gain: 0.16 + i * 0.035, attack: 0.002, echo: 0.5 })
  },
  collapse: (m, at) => {
    m.tone({ at, long: 1.3, from: 95, to: 27, gain: 0.9, attack: 0.01 })
    m.noise({ at, long: 1.9, from: 1500, to: 110, q: 0.5, gain: 0.8, attack: 0.02, echo: 0.6 })
    for (let i = 0; i < 8; i++) blow(m, at + 0.15 + i * vary(0.15, 0.5), vary(0.35, 0.4))
  },
  plunge: (m, at) => {
    m.noise({ at, long: 2.2, from: 350, to: 1500, q: 1.1, gain: 0.45, attack: 1.4, echo: 0.6 })
    m.tone({ at, long: 2.2, from: 210, to: 45, gain: 0.25, attack: 0.8, echo: 0.5 })
  },
  sack: (m, at) => {
    blow(m, at, 1)
    m.noise({ at, long: 0.35, from: 1400, to: 450, q: 0.6, gain: 0.4, attack: 0.01 })
    m.noise({ at: at + 0.1, long: 0.4, from: 4200, to: 2600, q: 0.9, gain: 0.09, attack: 0.05 })
  },
  ghost: (m, at) => {
    m.tone({ at, long: 1.6, from: 330, to: 520, shake: [5, 16], gain: 0.15, attack: 0.7, echo: 1 })
    m.noise({ at, long: 1.6, from: 600, to: 1900, q: 5, gain: 0.26, attack: 0.8, echo: 1 })
  },
  whoosh: (m, at) => m.noise({ at, long: 0.35, from: 380, to: 900, q: 1.2, gain: 0.2, attack: 0.14, echo: 0.5 }),
  rip: (m, at) => {
    for (let i = 0; i < 7; i++) m.noise({ at: at + i * 0.05, long: 0.07, from: vary(2300, 0.3), q: 1.1, gain: 0.34, attack: 0.004 })
    blow(m, at + 0.3, 0.8)
  },
} satisfies Record<string, Recipe>

export type SoundName = keyof typeof SOUNDS

/** Wyrównanie głośności: drobiazgi mają być słyszalne, a walący się grunt nie może zagłuszyć wszystkiego. */
const LEVELS: Partial<Record<SoundName, number>> = {
  tick: 3, key: 2.6, scribble: 1.8, parchment: 1.8, step: 1.8, stone: 1.4, crawl: 1.2, metal: 1.8, rat: 1.9, drip: 2, stow: 1.4,
  slash: 1.6, hurt: 1.4, slain: 1.4, strike: 1.2, claw: 1.2, nail: 1.3, refuse: 0.7, turn: 0.8, slab: 0.6, chest: 0.7, roar: 0.85, rip: 0.7, collapse: 0.65,
  cane: 3, farScratch: 2, farShriek: 1.3, splat: 1.6, tear: 0.65, burst: 0.85,
}

export function perform(m: Mixer, name: SoundName): void {
  m.level = LEVELS[name] ?? 1
  SOUNDS[name](m, 0)
}
