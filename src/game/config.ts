// Wszystkie liczby, którymi stroi się grę. Zmień i zapisz – Vite od razu odświeży grę.
import type { DungeonSize, HeroKind, HexKind, ItemKind, Lighting, MonsterKind, Prowling, SpellKind, TileKind, WeaponKind, World } from './types.ts'

/**
 * Przedstawienie postaci przed grą, w ms: dziura w suficie i zapalanie świec, twarze po kolei (wszystkie razem nie dłużej
 * niż `faces`), grób i zapadnięcie się ziemi. Żart psa spawacza wydłuża scenę przy grobie.
 */
export const PARADE = { look: 3600, face: 2300, faces: 9300, grave: 4300, joke: 8200, falls: 1900 } as const
export function paradeTimes({ heroes, joke }: { heroes: number; joke: boolean }) {
  const face = Math.min(PARADE.face, PARADE.faces / heroes)
  const grave = PARADE.look + face * heroes
  const jokes = grave + PARADE.grave
  const falls = jokes + (joke ? PARADE.joke : 0)
  return { face, grave, jokes, falls, end: falls + PARADE.falls }
}

export const PLAYER_MAX_HP = 5
/** Najwięcej graczy w jednej partii. */
export const MOST_PLAYERS = 8
/**
 * Ile ruchów w turze ma każda postać oraz ile uniesie zaklęć i broni (premie z broni się sumują).
 * Klucz ma u każdego jedno osobne miejsce. Łowca kuleje, a Wernyhora oszczędza nogi, więc robią o jeden ruch mniej.
 */
export const HERO_RULES: Record<HeroKind, { moves: number; spells: number; weapons: number }> = {
  kmicic: { moves: 4, spells: 3, weapons: 2 },
  szamanka: { moves: 4, spells: 3, weapons: 2 },
  dama: { moves: 4, spells: 4, weapons: 1 },
  lowca: { moves: 3, spells: 3, weapons: 2 },
  papug: { moves: 4, spells: 3, weapons: 1 },
  wernyhora: { moves: 3, spells: 3, weapons: 2 },
  spawacz: { moves: 4, spells: 3, weapons: 1 },
  krasnal: { moves: 5, spells: 3, weapons: 2 },
}
/** Zeberopodobny: tyle ma w turze własnych ruchów (tylko po odkrytych płytkach), o tyle szybciej biegnie i tyle razy na turę przybiega na róg. */
export const RIDE = { moves: 8, speed: 1.9, calls: 2 } as const
/**
 * Gruz Wernyhory: tyle życia zabiera temu, na kogo spadnie. Tyle ruchów kosztuje przebicie się kilofem przez jego gruz
 * i przez każdy inny zawał.
 */
export const RUBBLE = { damage: 1, moves: 2 } as const

/**
 * Ile płytek ma cały loch, nie licząc startowej. Gdy się skończą, wszystkie nieodkryte wyjścia są zawalone.
 * W każdej ze zwykłych komnat (`chamber`) coś czeka, więc ma ich być tyle, ile razem skrzyń (`CHESTS`) i potworów (`count`).
 * Komnaty ze źródłem i z teleportem są spokojne, więc liczą się jako korytarze i zajmują ich miejsca.
 */
export const TILE_LIMITS = { corridor: 64, chamber: 64 } as const
/** Tyle z miejsc na korytarze zajmują spokojne komnaty ze źródłem uzdrowienia. */
export const SPRINGS = 8
/** A tyle – spokojne komnaty z teleportem. */
export const PORTALS = 8
/** Skrzynie skarbów w całym lochu: tyle samo co kluczników, bo jeden klucz otwiera jedną. */
export const CHESTS = 12
/** Ile razy więcej płytek, źródeł, teleportów, skrzyń i potworów ma loch każdej wielkości. Zeber zawsze jest jeden. */
export const SIZES: Record<DungeonSize, number> = { normal: 1, double: 2 }
/** Boss może się pojawić dopiero, gdy odkryta jest większa część lochu niż ta. */
export const BOSS_AFTER = 0.5
/** Szansa, że odkryta płytka ma już zapalone pochodnie, i czy zawsze palą się przy źródle uzdrowienia. */
export const LIGHTS: Record<Lighting, Record<TileKind, number> & { spring: boolean }> = {
  dark: { corridor: 0, chamber: 0, spring: false },
  dungeon: { corridor: 0.35, chamber: 0.15, spring: true },
  tour: { corridor: 0.65, chamber: 0.5, spring: true },
  exhibition: { corridor: 1, chamber: 1, spring: true },
}
/** Szansa, że w ciemnej komnacie hula wiatr, który zdmuchuje świecę. */
export const WIND_CHANCE = 0.25

/** Kostka gracza: zadaje tyle obrażeń, ile wypadnie, plus premia z broni. */
export const PLAYER_DIE = [1, 2, 3, 4, 5, 6] as const
/** O tyle każda broń podnosi obrażenia gracza. */
export const WEAPON_BONUS: Record<WeaponKind, number> = { daggers: 1, sword: 2, axe: 3, wrecker: 5 }
/** Co pies spawacz zespawa z dwóch takich samych broni. Miecza rozpierdolu nie da się już ulepszyć. */
export const WELDS: Record<WeaponKind, WeaponKind | null> = { daggers: 'sword', sword: 'axe', axe: 'wrecker', wrecker: null }
/** Miecz ze sztyletami też da się zespawać. */
export const MIXED_WELD: WeaponKind = 'axe'
/** Potwór podpalony spawarką: tyle życia traci na początku swojej tury i przez tyle tur płonie. */
export const BURN = { damage: 1, turns: 3 } as const

/**
 * Zaklęcia: ile obrażeń zadają potworowi (0 – nie ranią) i czy działają też poza walką, za jeden ruch.
 * Każde działa raz.
 */
export const SPELLS: Record<SpellKind, { damage: number; anywhere: boolean }> = {
  pain: { damage: 2, anywhere: false },
  death: { damage: 3, anywhere: true },
  healing: { damage: 0, anywhere: true },
}
/** Czar śmierci: tyle życia od razu traci trafiony gracz, a tyle potem co turę zabiera mu udręka. */
export const CURSE = { strike: 1, bite: 1 } as const
/** Tyle milisekund trafiony potwór jest ogłuszony: w tym czasie trzeba wybrać zaklęcie i narysować znak. */
export const STUN_TIME = 10000
/** Pokonany utopiec: tyle milisekund ma jego pogromca, żeby narysować kłódkę. */
export const LOCK_TIME = 15000
/** Klątwy krasnala w takiej kolejności, w jakiej stoją w jego księdze. Każda spala jeden zwój z plecaka i kosztuje ruch. */
export const GNOME_HEXES = ['slow', 'disarm', 'silence', 'possess'] as const satisfies readonly HexKind[]
/** O tyle ruchów mniej ma spowolniony gracz, ale zawsze zostaje mu przynajmniej jeden. */
export const SLOWNESS = 2
/** Tyle ze swoich ruchów krasnal może zrobić w opętanym ciele. */
export const POSSESSION = 2
/** Kmicic, który doczołga się do zdrowia, ma jeszcze w tej samej turze tyle ruchów, ale tylko raz na turę. */
export const REVIVAL = 2
/** Tyle ruchów zostaje Papugowi, gdy doleci na czyjeś ramię. */
export const AFTER_FLIGHT = 1
/** O tyle każde udane zaklęcie wydłuża Czarnej damie czas na następne, do końca walki. */
export const SPELL_TIME_BONUS = 3000
/** Jaka część rysunku musi się pokryć ze znakiem, żeby zaklęcie zadziałało. */
export const SPELL_ACCURACY = 0.5
/** Tak blisko końca znaku (K), w jego jednostkach, ręka musi dojechać, zanim się oderwie. */
export const SPELL_FINISH = 14

interface Fighter {
  /** Najmniej i najwięcej ataków w jednej sekwencji uników. */
  attacks: readonly [number, number]
  /** Jak często unik wymaga jednego, dwóch i trzech klawiszy naraz (liczby porównywane ze sobą). */
  chords: readonly [number, number, number]
}

interface MonsterRules extends Fighter {
  hp: number
  /** Sześć ścianek kostki potwora; 0 to pudło. */
  die: readonly [number, number, number, number, number, number]
  /** Co wypada z potwora po walce; z bossa zamiast przedmiotu wylatuje skarb (`TREASURE`). */
  drop: ItemKind | null
  /** Ilu jest w całym lochu. */
  count: number
  /** Ile razy dłuższe ma ruchy od innych potworów. */
  pace?: number
  /** Tyle życia wraca mu na początku każdej tury gracza: chłepcze krew z ziemi. */
  drinks?: number
  /** Siedzi w swojej kałuży i nigdzie się nie rusza, a jego pogromca może rzucić na kogoś kłódkę. */
  drowned?: boolean
  /** Boss: jest jeden na cały loch, a jego śmierć kończy grę. */
  boss?: boolean
}

export const MONSTERS: Record<MonsterKind, MonsterRules> = {
  rat: { hp: 6, die: [0, 0, 1, 1, 2, 2], attacks: [1, 5], chords: [1, 0, 0], drop: 'daggers', count: 6 },
  keeper: { hp: 8, die: [0, 1, 1, 1, 2, 2], attacks: [3, 5], chords: [65, 35, 0], drop: 'key', count: 12 },
  swordsman: { hp: 9, die: [0, 0, 1, 1, 2, 3], attacks: [2, 5], chords: [45, 45, 10], drop: 'sword', count: 5 },
  axeman: { hp: 10, die: [0, 0, 0, 2, 2, 3], attacks: [2, 4], chords: [30, 45, 25], drop: 'axe', count: 5 },
  bies: { hp: 8, die: [0, 0, 1, 1, 2, 2], attacks: [2, 4], chords: [55, 40, 5], drop: 'pain', count: 5 },
  licho: { hp: 7, die: [0, 0, 1, 1, 2, 3], attacks: [3, 6], chords: [65, 30, 5], drop: 'death', count: 5 },
  wapierz: { hp: 9, die: [0, 1, 1, 1, 2, 3], attacks: [3, 5], chords: [45, 40, 15], drop: 'healing', count: 7 },
  utopiec: { hp: 8, die: [0, 1, 1, 1, 2, 2], attacks: [2, 5], chords: [45, 45, 10], drop: null, count: 6, drowned: true },
  zeber: { hp: 15, die: [2, 2, 3, 3, 4, 5], attacks: [3, 5], chords: [20, 50, 30], drop: null, count: 1, pace: 2, drinks: 3, boss: true },
}

/** Tyle punktów daje skarb bossa. Skrzynia daje 1. */
export const TREASURE = 1.5

/** Ustawienia świata, od których zaczyna się wybór przed grą. */
export const DEFAULT_WORLD: World = { prowling: 'restless', monsters: Object.keys(MONSTERS) as MonsterKind[], lighting: 'dungeon', size: 'normal' }

/**
 * Czas na unik (w milisekundach): przed potworem o `hp` punktach życia jest to `ms`,
 * a każdy punkt życia więcej zabiera `perHp`. Im twardszy potwór, tym mniej czasu, ale nigdy mniej niż `least`.
 */
export const REACTION = { hp: 6, ms: 2000, perHp: 175, least: 1150 } as const

/** O tyle pól powalony Kmicic może się przeczołgać w każdej turze, w której leży. */
export const CRAWL_STEPS = 4
/** Druga kostka Kmicica, gdy walczy dwiema szablami. */
export const FENCER_DIE = [1, 2, 3, 4] as const
/** Druga kostka Czarnej damy, w każdej walce; 0 to pudło. */
export const GHOST_DIE = [0, 0, 1, 2] as const
/** Druga kostka bestii, w którą zmienia się Łowca; 0 to pudło. */
export const BEAST_DIE = [0, 0, 2, 2, 3, 3] as const
/** Po tylu pokonanych przeciwnikach Łowca może się zmienić w bestię, choćby nikt nie był ranny. */
export const BEAST_KILLS = 3
/** Kac bestii: przez tyle następnych tur Łowca nie może się znów zmienić. */
export const HANGOVER = 1
/** Bagnet Papuga tyle razy mnoży premię z broni, którą się na nim osadzi. */
export const BAYONET = 2
/** Strzał Papuga w nogę potwora, po bezbłędnej sekwencji uników i po drugiej, błyskawicznej. */
export const SHOT_DAMAGE = 1
/** Błyskawiczna sekwencja przed drugim strzałem: ile klawiszy po kolei i ile milisekund na każdy. */
export const RAPID = { attacks: 4, ms: 800 } as const
/** Tyle życia Papug oddaje temu, komu siada na ramieniu. */
export const PERCH_HEAL = 1
/**
 * Wykończeniówki: z ilu ciosów składa się każda (po jednym klawiszu na cios, najwyżej sześć)
 * i przez ile milisekund leci przez ekran pierwszy klawisz; każdy następny jest o `faster` szybszy.
 */
export const FINISHERS: Record<MonsterKind, { blows: number; ms: number }> = {
  rat: { blows: 2, ms: 1700 },
  licho: { blows: 3, ms: 1650 },
  keeper: { blows: 3, ms: 1600 },
  bies: { blows: 4, ms: 1600 },
  utopiec: { blows: 4, ms: 1600 },
  wapierz: { blows: 4, ms: 1550 },
  swordsman: { blows: 5, ms: 1550 },
  axeman: { blows: 5, ms: 1500 },
  zeber: { blows: 6, ms: 1500 },
}
/** `stun` – potwór chwieje się w ciemności, zanim ruszy pierwszy klawisz, `gap` – przerwa przed każdym następnym, a `overlap` – jaka część klawisza musi być w polu. */
export const FINISH = { stun: 1500, gap: 260, faster: 90, overlap: 0.5 } as const
/** Gracz, któremu zostało tyle życia, budzi w Łowcy bestię i może paść jej ofiarą. */
export const PREY_HP = 1
/** Tyle dłoni może przebić sobie Łowca. Każda zabiera 1 z rzutu i premię z jednej broni. */
export const HANDS = 2
/** Tyle płytek do wyboru wróży sobie Szamanka. */
export const FORESEEN_TILES = 2
/** Światło Szamanki, które rozbłyska po bezbłędnej sekwencji uników, sięga o tyle pól w każdą stronę, także na ukos. */
export const GLOW_REACH = 1

/**
 * Gracz komputerowy: jak często myli się przy każdym uniku (`slip`), odrywa rękę przy pierwszym rysowaniu
 * znaku (`botch`), dostrzega zjawę (`alert`), rzuca na ciebie czar śmierci, gdy go ma (`spite`), i gubi rytm
 * wykończeniówki (`fumble`). Od 0 do 1.
 */
export const BOT = { slip: 0.12, botch: 0.2, alert: 0.75, spite: 0.5, fumble: 0.1 } as const

/** O ile pól najwyżej przechodzi potwór w swojej turze (boss `pace` razy dalej). Niespokojny losuje, ile z nich zrobi, a żądny krwi goni, póki może. */
export const PROWL_STEPS: Record<Prowling, number> = { still: 0, restless: 4, bloodthirsty: 8 }

/** Przy tylu punktach strachu zaczyna się totalny lęk: z ciemności wyskakują zjawy. */
export const FEAR_MAX = 10
/** Z płonącą świecą strach rośnie o tyle wolniej: to mnożnik każdego przyrostu. */
export const FEAR_CANDLE = 0.25
/** Tyle zabiera pełny strach z każdego rzutu gracza kostką. */
export const FEAR_PENALTY = 1
/**
 * Panika, drugi pasek: ładuje się dopiero, gdy strach jest pełny, po `PANIC_STEP` za każdy
 * ruch w ciemności. Wejście w światło zeruje ją od razu.
 */
export const PANIC_MAX = 10
export const PANIC_STEP = 2
/** O tyle spada strach za każdy ruch, który kończy się w świetle pochodni. */
export const FEAR_RELIEF = 3
/** Szansa na zjawę po każdym ruchu w ciemności, gdy strach jest pełny. */
export const SCARE_CHANCE = 0.2
/**
 * Czas na spojrzenie na migający wykrzyknik i na unik przed zjawą (w milisekundach): przy
 * pustym pasku paniki i przy pełnym. Pomiędzy nimi czas skraca się równomiernie. Sam obrót
 * klawiszem do zjawy za plecami trwa ok. 1,2 s, więc krótsze ostrzeżenie nie daje już szans.
 */
export const SCARE_TIME = { warning: [2000, 1700], dodge: [2000, 1000] } as const
/** Tyle życia zabiera zjawa, jeśli gracz jej nie zauważy albo nie zrobi uniku. */
export const SCARE_DAMAGE = 1
/**
 * Zasięg spojrzenia: o tyle stopni od środka ekranu, w każdą stronę, coś może być
 * odsunięte i wciąż się liczy. `exit` dotyczy przejść (tam prowadzi W), a `scare`
 * wykrzyknika, który trzeba zauważyć.
 */
export const GAZE = { exit: 35, scare: 35 } as const
/** Szybkość chodzenia do przodu i do tyłu, w płytkach na sekundę. */
export const WALK_SPEED = { ahead: 0.5, back: 0.5 } as const
/** Szybkość obracania się klawiszami A i D, w stopniach na sekundę. */
export const TURN_SPEED = 130
/** Mysz: przesunięcie o tę część szerokości okna obraca o 90 stopni. */
export const MOUSE_QUARTER = 0.36

/** Uniki przed zjawą: tyle samo co przed szczurem i też po jednym klawiszu. */
export const SCARE: Fighter = { attacks: [1, 5], chords: [1, 0, 0] }

/** Klawisze uników: cały dolny rząd, więc nie mylą się z chodzeniem. */
export const DODGE_KEYS = ['Z', 'X', 'C', 'V', 'B'] as const

/** Jak długo trwają etapy, które kończą się same (w milisekundach). */
export const DURATION = {
  /** Skarpa na ekranie tytułowym pęka i osuwa się w mrok. */
  plunge: 3700,
  /** Pierwszy worek spada na ziemię i wstępuje w niego duch; każdy następny szybko spada na stos. */
  sackFirst: 4800,
  sackNext: 1050,
  /** Tyle bot ogląda jedną postać. */
  botAim: 1150,
  /** Wybrana postać wchodzi w worek, worki zamieniają się w postacie, a te otwierają oczy w lochu. */
  possess: 1700,
  rouse: 3750,
  /** Mruganie, a potem wstawanie (`rise`). */
  wake: 3900,
  turnIntro: 1700,
  /** Przejście przez próg na odkrytą płytkę i wejście w mrok nowej. */
  walk: 900,
  walkNewTile: 1300,
  ride: 620,
  eventMonster: 1700,
  /** Boss: oczy w mroku, skrzydła zamykają wyjścia, skok w twarz i powrót na swoje miejsce. */
  eventBoss: 4300,
  /** Pierwsze spotkanie z potworem: każdy ma własne wejście, a boss – całą scenę. */
  eventFirst: 3400,
  eventDebut: 7900,
  eventChest: 1300,
  /** Krasnal plącze się o brodę. */
  trip: 1500,
  dodgeResult: 720,
  dodgeFailed: 1100,
  dodgeWon: 1000,
  diceRoll: 850,
  /** Zamach gracza i cios potwora: obrażenia wchodzą dopiero na ich końcu. */
  playerStrike: 430,
  foeStrike: 520,
  diceResult: 1250,
  /** Pergamin płonie i znak leci w potwora, a potem potwór wije się z bólu. */
  spellCast: 1300,
  spellHit: 1500,
  /** Czar śmierci leci do ofiary; udręka zabiera życie na początku tury. */
  curseStrike: 2300,
  curseBite: 1700,
  /** Znak klątwy leci do ofiary i wypala się na niej. */
  hexCast: 1300,
  hexStrike: 2400,
  /** Egzorcyzm Łowcy: gwóźdź w dłoni i cofanie czasu; na wylot trwa dłużej. */
  nail: 3000,
  nailThrough: 3700,
  /** Przemiana w bestię i z powrotem, jedna płytka biegu i rozszarpanie ofiary. */
  morphBeast: 4300,
  morphHuman: 2600,
  pounceStep: 430,
  maul: 2900,
  /** Przemiana w nietoperza, lot przez jedną płytkę, najdłuższy cały lot i powrót do własnej postaci. */
  batMorph: 2400,
  batStep: 1100,
  batLongest: 10000,
  batLand: 1700,
  foeDead: 1300,
  /** Boss pada, rozsypuje się i wylatuje z niego skarb. */
  bossDead: 2600,
  trophy: 2600,
  retreatStep: 700,
  fall: 1900,
  /** Wstawanie z ziemi: na początku tury i po uzdrowieniu na leżąco. */
  rise: 2900,
  healRising: 3800,
  pickup: 2300,
  unlock: 1150,
  chestOpen: 2100,
  gust: 2400,
  relight: 1900,
  glow: 1700,
  /** Papug celuje i strzela w nogę. W błyskawicznej sekwencji wszystko trwa krócej. */
  aim: 620,
  shot: 1150,
  rapidNext: 170,
  rapidWon: 420,
  rapidFailed: 900,
  /** Papug trzepocze skrzydłami w ciemnym przejściu, a potem to, co tam siedziało, wyłazi oszołomione. */
  scout: 2100,
  lure: 2300,
  /** Lot na ramię innego gracza: start, jedna płytka, najdłuższy cały lot i lądowanie. */
  glideStart: 700,
  glideStep: 620,
  glideLongest: 6000,
  perch: 2300,
  /** Róg i przybiegający zeberopodobny, zsiadanie, walący się strop, przygnieciony gracz i jedno kopanie kilofem. */
  horn: 4200,
  dismount: 1700,
  bury: 2600,
  crushed: 1900,
  dig: 2500,
  /** Spawanie dwóch broni, podpalenie potwora i jego płonięcie na początku tury. */
  weld: 3000,
  ignite: 1900,
  burn: 1100,
  /** Cios wykończeniówki, ostatni cios i rozpad potwora na kawałki. */
  blow: 900,
  lastBlow: 1050,
  gore: 3000,
  foeTorn: 900,
  crawl: 1300,
  heal: 2000,
  /** Wejście w teleport i wyjście z drugiego. */
  portalIn: 1000,
  portalOut: 900,
  /** Tura potworów: chwila na znalezienie ich na mapie, jeden krok i chwila na koniec. */
  prowlIntro: 900,
  prowlStep: 420,
  prowlEnd: 600,
  /** Zjawa wyskakuje na gracza, rani go albo rozwiewa się w dym. */
  scareLeap: 950,
  scareHit: 1500,
  scareGone: 1200,
} as const
