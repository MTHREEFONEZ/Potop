/** Kierunki świata: 0 = północ, 1 = wschód, 2 = południe, 3 = zachód. */
export type Dir = 0 | 1 | 2 | 3

export interface Cell {
  x: number
  y: number
}

export type TileKind = 'corridor' | 'chamber'
/** Kształt niezależny od obrotu: prosto, zakręt, rozdroże (trzy wyjścia) i skrzyżowanie. */
export type TileForm = 'straight' | 'corner' | 'fork' | 'cross'
/** Niezwykłe komnaty: źródło uzdrowienia albo teleport w ścianie. */
export type Wonder = 'spring' | 'portal'

/** Wylosowana płytka, zanim gracz wybierze, jak ją obrócić. */
export interface TileSpec {
  kind: TileKind
  form: TileForm
  wonder: Wonder | null
}

export type Exits = readonly [boolean, boolean, boolean, boolean]

/** Jedno z możliwych ustawień płytki. */
export interface Placement {
  exits: Exits
  /** Ściana, w której jest teleport. */
  portal: Dir | null
}

/** Wylosowana płytka i wszystkie jej ustawienia. */
export interface Card {
  spec: TileSpec
  options: readonly Placement[]
}

export type WeaponKind = 'daggers' | 'sword' | 'axe' | 'wrecker'
/** Jednorazowe zaklęcia spisane na pergaminie. */
export type SpellKind = 'pain' | 'death' | 'healing'
/**
 * Klątwy: kłódka utopca i cztery krasnala – spowolnienie, rozbrojenie z broni (`disarm`) albo ze zwojów (`silence`) i opętanie.
 * Oba rozbrojenia mają ten sam znak.
 */
export type HexKind = 'lock' | 'slow' | 'disarm' | 'silence' | 'possess'
/** Wszystko, co rysuje się na pergaminie. */
export type SigilKind = SpellKind | HexKind
export type ItemKind = 'key' | SpellKind | WeaponKind

/** Szczur, szkielet klucznik, szkielet z mieczem, topornik, młody bies, licho, wąpierz, utopiec i Zeber – boss. */
export type MonsterKind = 'rat' | 'keeper' | 'swordsman' | 'axeman' | 'bies' | 'licho' | 'wapierz' | 'utopiec' | 'zeber'
/** Co czeka w nowej komnacie. */
export type Encounter = MonsterKind | 'chest'
/** Zjawy totalnego lęku: blada twarz, las rąk i wielka paszcza. */
export type ScareKind = 'wraith' | 'hands' | 'maw'
export type Attacker = MonsterKind | ScareKind

export interface Monster {
  kind: MonsterKind
  hp: number
  /** Papug zbił go z tropu: swoją najbliższą turę przestoi. */
  dazed?: boolean
  /** Pies spawacz go podpalił: przez tyle swoich tur w tej walce straci jeszcze po jednym życiu. */
  burning?: number
}

export interface Tile extends Cell {
  kind: TileKind
  exits: Exits
  /** Ściana, w której jest teleport. Działa, gdy na mapie jest jeszcze jakiś inny. */
  portal: Dir | null
  /** Czy można się tu uzdrowić. */
  healing: boolean
  /** Czy na płytce płoną pochodnie. */
  lit: boolean
  /** Czy hula tu wiatr: każde wejście z zapaloną świecą kończy się jej zgaśnięciem. */
  windy: boolean
  /** Czy wydarzenie w komnacie zostało już wylosowane. */
  visited: boolean
  monster: Monster | null
  /** Otwarta skrzynia zostaje tylko na czas animacji, potem znika. */
  chest: 'closed' | 'open' | null
  /** Przedmioty leżące na podłodze – może je podnieść każdy gracz. */
  items: readonly ItemKind[]
  /** Kałuża, w której pływa albo pływał utopiec. */
  puddle?: boolean
  /** Zasypana przez Wernyhorę: nie da się tędy przejść, dopóki ktoś jej nie odkopie. */
  rubble?: boolean
  /** Tylko płytka startowa: ile razy większy od zwykłego jest ten loch. */
  scale?: number
}

export type Tiles = Readonly<Record<string, Tile>>

/** Jak zachowują się potwory w swojej turze: stoją, krążą po ciemnych korytarzach albo gonią graczy. */
export type Prowling = 'still' | 'restless' | 'bloodthirsty'
/** Ile jest pochodni: żadnych, zwyczajnie, dużo albo wszędzie. */
export type Lighting = 'dark' | 'dungeon' | 'tour' | 'exhibition'

/** Jak duży jest loch: zwykły albo z dwa razy większą liczbą płytek, potworów i skrzyń. */
export type DungeonSize = 'normal' | 'double'

/** Ustawienia świata, wybierane przed grą. */
export interface World {
  prowling: Prowling
  /** Potwory, które mogą się pojawić. */
  monsters: readonly MonsterKind[]
  lighting: Lighting
  size: DungeonSize
}

/** Postacie do wyboru przed grą. */
export type HeroKind = 'kmicic' | 'szamanka' | 'dama' | 'lowca' | 'papug' | 'wernyhora' | 'spawacz' | 'krasnal'
/** Ciało, które widać: postać albo bestia, w którą zmienia się Łowca. */
export type BodyKind = HeroKind | 'bestia'

export interface Player {
  hero: HeroKind
  cell: Cell
  /** Przejście albo ściana, na którą gracz patrzy. Tam pójdzie. */
  dir: Dir
  /** W którą stronę szedł, gdy tu stanął: za plecami ma wejście, przez które wszedł. */
  heading: Dir
  hp: number
  /** Zaklęcia; ile ich zmieści, mówi HERO_RULES, tak samo jak przy broni. */
  items: readonly SpellKind[]
  weapons: readonly WeaponKind[]
  /** Klucz ma własne, jedno miejsce. */
  hasKey: boolean
  points: number
  /** Od 0 do FEAR_MAX. Rośnie w ciemności, spada w świetle pochodni. */
  fear: number
  /** Od 0 do PANIC_MAX. Ładuje się przy pełnym strachu, a światło od razu ją zeruje. */
  panic: number
  /** Czy świeca się pali. Zgaszoną można zapalić od ognia z tego samego pola (patrz `fireNearby`). */
  candle: boolean
  /** Leży na ziemi po utracie całego życia. Następną turę odda na regenerację, a wstanie dopiero w kolejnej. */
  downed: boolean
  /** O ile pól powalony Kmicic może się jeszcze przeczołgać. */
  crawl: number
  /** Udręka: klątwa, która na początku każdej tury zabiera życie. Zdejmuje ją uzdrowienie albo omdlenie. */
  cursed: boolean
  /** Bestia już raz go rozszarpała: nie zapoluje na niego znowu, dopóki się nie uzdrowi. */
  mauled: boolean
  /** Czy Łowca jest teraz bestią. */
  beast: boolean
  /** Ile dłoni Łowca przebił sobie na wylot (0–2): najpierw prawą, potem lewą. Zagoi je uzdrowienie. */
  wounds: number
  /** Ilu przeciwników Łowca pokonał w ludzkiej postaci od ostatniej przemiany, którą obudziły walki. */
  kills: number
  /** Kac bestii: przez tyle końców swojej tury Łowca nie może się znów zmienić. */
  hangover: number
  /** Czy Wernyhora siedzi na zeberopodobnym. */
  riding: boolean
  /** Pole, z którego właśnie przyjechał: tylko to może zasypać. */
  behind: Cell | null
  /** Klątwa kłódki: nie rzuci żadnego zaklęcia i nie użyje umiejętności postaci. Zdejmuje ją uzdrowienie; nosi ją najwyżej jeden gracz. */
  locked: boolean
  /** Klątwy krasnala, do końca najbliższej tury ofiary: mniej ruchów, broń bez premii i zwoje nie do odczytania. */
  slowed: boolean
  disarmed: boolean
  silenced: boolean
}

/** Cel łowów: potwór albo ranny gracz i droga do niego, po której biegnie pas krwi. */
export interface Prey {
  path: readonly Cell[]
  /** Gracz, na którego poluje bestia; null – to potwór. */
  victim: PlayerIndex | null
}

/** Numer gracza; kolory graczy są w `PLAYER_LOOKS`. */
export type PlayerIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7

/** Wędrówka jednego potwora: pola po kolei, od tego, na którym stał. */
export interface Prowl {
  monster: Monster
  path: readonly Cell[]
  /** Na końcu drogi rozwala gruz Wernyhory. */
  breaks?: boolean
}

export type DodgeOutcome = 'dodged' | 'wrongKey' | 'tooSlow'

export type Phase =
  | { name: 'title' }
  /** Po „Graj": ziemia pod nogami się zapada i gracz spada w ciemność. */
  | { name: 'plunge' }
  /**
   * Wybór postaci po kolei dla każdego gracza. `chosen` to postacie wzięte przez poprzednich, a `choice` – ta nad workiem.
   * Najpierw pojawia się worek: pierwszy leży na ziemi i wstępuje w niego duch, a każdy następny spada na stos.
   */
  | { name: 'sack'; choice: HeroKind; chosen: readonly HeroKind[] }
  /** Gracz wybiera. `plan` to postać, którą upatrzył sobie bot; null – decyduje człowiek. */
  | { name: 'heroes'; choice: HeroKind; chosen: readonly HeroKind[]; plan: HeroKind | null }
  /** Wybrana postać wstępuje w worek. */
  | { name: 'possess'; choice: HeroKind; chosen: readonly HeroKind[] }
  /** Wszyscy mają już postacie: człowiek ustawia świat. */
  | { name: 'world' }
  /** Świat gotowy: worki zamieniają się w postacie. */
  | { name: 'rouse' }
  /** Przedstawienie postaci: patrzą w dziurę w suficie, idą ze świecami przez mrok i stają nad grobem, a tam zapada się ziemia. `joke` – jest z nimi pies spawacz. */
  | { name: 'parade'; heroes: number; joke: boolean }
  /** Postacie budzą się na płytce startowej. */
  | { name: 'wake' }
  /** `awake` – gracz dopiero co otworzył oczy, więc obraz nie wyłania się drugi raz z mroku. */
  | { name: 'turnIntro'; awake?: boolean; /** Ranny boss napił się krwi i odzyskał trochę życia. */ drank?: boolean }
  /** Kilka osób przy jednym komputerze: gra czeka, aż usiądzie przy nim następna, i dopiero wtedy zaczyna się etap `then`. */
  | { name: 'handover'; then: Phase }
  | { name: 'explore' }
  /** Gracz obraca wylosowaną płytkę: `card` to jej numer (Szamanka wróży dwie), a `turn` – numer ustawienia. */
  | { name: 'choose'; target: Cell; dir: Dir; cards: readonly Card[]; card: number; turn: number; /** Papug tylko zagląda: nie wejdzie tam i nie straci ruchu. */ scout?: boolean }
  /** `placed` – na płytkę odkrytą w tym ruchu, `breach` – przez wyrwę w murze, a nie przejściem. */
  | { name: 'walk'; from: Cell; to: Cell; dir: Dir; placed: boolean; breach: boolean; /** Wierzchem idzie się szybciej. */ riding?: boolean; /** Zeberopodobny właśnie rozbija na progu zawał. */ smash?: boolean }
  /** `meeting` mówi, czy potwora widać pierwszy raz, czy znowu, czy to on dopadł gracza w turze potworów, czy bestia jego. */
  | { name: 'event'; event: 'monster' | 'chest'; meeting: 'first' | 'again' | 'ambush' | 'hunt'; /** Boss rzuca się graczowi prosto w twarz. */ boss?: boolean }
  /** Krasnal plącze się o własną brodę, więc zamiast uników od razu obrywa. */
  | { name: 'trip' }
  /** Trzeba przytrzymać naraz wszystkie klawisze z `keys`; `held` to te, które już są wciśnięte. */
  | { name: 'dodge'; by: Attacker; attack: number; total: number; keys: readonly string[]; held: readonly string[]; ms: number; /** Błyskawiczna sekwencja Papuga: stawką jest drugi strzał, a pomyłka nic nie kosztuje. */ rapid?: boolean }
  | { name: 'dodgeResult'; by: Attacker; attack: number; total: number; keys: readonly string[]; outcome: DodgeOutcome; rapid?: boolean }
  /** Papug celuje w nogę potwora, a potem strzela; obrażenia są wtedy już wpisane. `second` – to drugi strzał. */
  | { name: 'aim'; second: boolean }
  | { name: 'shot'; second: boolean }
  | { name: 'playerRoll' }
  /** `extra` to druga, czworościenna kostka: Kmicica z dwiema szablami albo Czarnej damy (0 to pudło). */
  | { name: 'playerRolling'; face: number; extra: number | null }
  /** Kość Łowcy już leży: może uderzyć albo wbić gwóźdź, cofnąć czas i rzucić jeszcze raz. */
  | { name: 'fate'; face: number }
  /** Egzorcyzm: gwóźdź wchodzi w dłoń, płytko albo na wylot (`through`), a czas się cofa. */
  | { name: 'nail'; face: number; hand: 'right' | 'left'; through: boolean }
  /** Łowca zmienia się w bestię albo z powrotem w człowieka; `loot` – z łupem odebranym ofierze. */
  | { name: 'morph'; into: 'beast' | 'human'; fighting: boolean; loot: boolean }
  /** Bestia wybiera na mapie, za którym pasem krwi pobiegnie. */
  | { name: 'hunt'; options: readonly Prey[]; choice: number }
  /** Bestia biegnie po pasie krwi, pole po polu. */
  | { name: 'pounce'; path: readonly Cell[]; step: number; dir: Dir; victim: PlayerIndex | null }
  /** Bestia rozszarpuje gracza; stracone życie jest już wpisane. */
  | { name: 'maul'; victim: PlayerIndex }
  /** Ofiara miała kilka rzeczy: bestia wybiera, którą zabierze. */
  | { name: 'loot'; victim: PlayerIndex }
  /** Gracz tnie bronią; obrażenia wchodzą na końcu zamachu. */
  | { name: 'playerStrike'; face: number; extra: number | null }
  | { name: 'playerHit'; face: number; extra: number | null }
  /**
   * Trafiony potwór jest ogłuszony, a gracz ma `ms` milisekund, żeby dorzucić zaklęcie. `spell` to
   * zaklęcie, które właśnie rysuje, `slot` – jego miejsce w plecaku, `score` – pokrycie (0–1)
   * ostatniej nieudanej próby, a `lifted` mówi, czy przepadła, bo ręka oderwała się przed końcem znaku.
   */
  | { name: 'stunned'; ms: number; spell: SpellKind | null; slot: number; score: number | null; lifted: boolean; /** Zwoje, które już rozwinął: każdy tylko za pierwszym razem daje czas od nowa. */ opened: readonly number[] }
  /** Pergamin spala się, a znak leci w potwora; obrażenia wchodzą na końcu. */
  | { name: 'spellCast'; spell: SpellKind }
  | { name: 'spellHit'; spell: SpellKind }
  /** Zaklęcie rzucane poza walką: gracz rysuje znak bez pośpiechu. Pola jak w `stunned`. */
  | { name: 'ritual'; spell: SpellKind; slot: number; score: number | null; lifted: boolean }
  | { name: 'ritualCast'; spell: SpellKind }
  /** Czar śmierci znalazł ofiarę: stracone życie i udręka są już wpisane. */
  | { name: 'curseStrike'; victim: PlayerIndex }
  /** Krasnal wertuje księgę klątw: `choice` to numer w `GNOME_HEXES`, a `slot` – miejsce w plecaku ze zwojem, który za nią spłonie. */
  | { name: 'grimoire'; choice: number; slot: number }
  /** Rysowanie klątwy, `score` i `lifted` jak w `stunned`. Na kłódkę utopca jest tylko `ms` milisekund; null – bez pośpiechu. */
  | { name: 'incant'; hex: HexKind; ms: number | null; score: number | null; lifted: boolean; slot: number }
  /** Gracz wybiera, kogo dosięgnie klątwa. */
  | { name: 'hex'; hex: HexKind; options: readonly PlayerIndex[]; choice: number }
  /** Znak klątwy leci do ofiary, a potem się na niej wypala; skutek jest wtedy już wpisany. */
  | { name: 'hexCast'; hex: HexKind; victim: PlayerIndex }
  | { name: 'hexStrike'; hex: HexKind; victim: PlayerIndex }
  /** Udręka na początku tury zabiera życie. */
  | { name: 'curseBite' }
  /** Gracz jako nietoperz leci do uzdrowienia; `path` to pola po kolei, od tego, na którym stał. */
  | { name: 'batFlight'; path: readonly Cell[] }
  /** Nietoperz zmienia się z powrotem w gracza, już zdrowego. */
  | { name: 'batLand' }
  /** `blind` – Szamanka oślepiła potwora, więc na pewno spudłuje. */
  | { name: 'foeRolling'; face: number; blind?: boolean }
  /** Potwór rzuca się na gracza. */
  | { name: 'foeStrike'; face: number; blind?: boolean }
  | { name: 'foeHit'; face: number; blind?: boolean }
  /**
   * Wykończeniówka: potwór bez życia ledwie stoi, robi się ciemno, a z lewej na prawą leci klawisz `keys[step]`.
   * Przed startem czeka `lead` ms, a przez ekran leci `ms`.
   */
  | { name: 'finish'; kind: MonsterKind; /** Która z trzech wykończeniówek tego potwora: 0–2. */ style: number; keys: readonly string[]; step: number; lead: number; ms: number }
  /** Cios wykończeniówki; po ostatnim potwór rozpada się na kawałki. */
  | { name: 'blow'; kind: MonsterKind; style: number; keys: readonly string[]; step: number }
  | { name: 'gore'; kind: MonsterKind; style: number }
  /** `torn` – po wykończeniówce nie ma już czego kłaść na ziemi. */
  | { name: 'foeDead'; kind: MonsterKind; torn?: boolean; style?: number }
  /** Pogromca bossa bierze jego skarb; punkty są już wpisane. */
  | { name: 'trophy' }
  /** Koniec gry: liczenie punktów. Pogromca bossa to gracz, który ma turę. */
  | { name: 'finale' }
  | { name: 'retreat'; path: readonly Cell[]; step: number; dir: Dir }
  | { name: 'fall' }
  | { name: 'downed' }
  | { name: 'rest' }
  /** Powalony Kmicic czołga się na sąsiednie pole; `resting` mówi, czy to już tura odpoczynku. */
  | { name: 'crawl'; from: Cell; to: Cell; dir: Dir; resting: boolean }
  /** Gracz podnosi przedmiot wolną ręką i go chowa; `slot` to miejsce, w które trafi broń albo zwój. */
  | { name: 'pickup'; item: ItemKind; slot: number; dropped: ItemKind | null }
  /** Gracz wybiera, co wyrzucić na ziemię. */
  | { name: 'drop' }
  /** Na broń albo zwój z ziemi nie ma miejsca: gracz wybiera, co za nie wyrzuca. */
  | { name: 'swap'; item: WeaponKind | SpellKind }
  /** Klucz przekręca się w zamku skrzyni. */
  | { name: 'unlock' }
  | { name: 'chestOpen' }
  /** Miga wykrzyknik: gracz ma `ms` milisekund, żeby spojrzeć w stronę `from`. */
  | { name: 'scareWarning'; scare: ScareKind; from: Dir; ms: number }
  /** Gracz patrzy w dobrą stronę: zjawa wyskakuje, ale da się jej uniknąć. */
  | { name: 'scareLeap'; scare: ScareKind; from: Dir }
  | { name: 'scareHit'; scare: ScareKind; from: Dir; seen: boolean }
  | { name: 'scareGone'; scare: ScareKind }
  /** Podmuch wiatru zdmuchuje świecę. */
  | { name: 'gust' }
  /** Po bezbłędnych unikach Szamanka rozświetla swoje pole i osiem wokół, a w walce (`fighting`) także oślepia potwora. */
  | { name: 'glow'; fighting: boolean }
  /** Papug trzepocze i skrzeczy w ciemnym przejściu, a potem wychodzi stamtąd zbity z tropu potwór (`lure`). */
  | { name: 'scout'; target: Cell; dir: Dir }
  | { name: 'lure'; target: Cell; dir: Dir }
  /** Papug wybiera gracza, na którego ramię poleci, leci tam po polach `path` i siada; życie jest już wtedy dodane. */
  | { name: 'roost'; options: readonly PlayerIndex[]; choice: number }
  | { name: 'glide'; path: readonly Cell[]; host: PlayerIndex }
  | { name: 'perch'; host: PlayerIndex }
  /** Wernyhora dmie w róg i z mroku przybiega zeberopodobny; potem może z niego zejść. */
  | { name: 'horn' }
  | { name: 'dismount' }
  /** Zeberopodobny kopie w strop i pole `target` się wali; kto tam był (`victims`), obrywa i ucieka. */
  | { name: 'bury'; target: Cell; dir: Dir; victims: readonly PlayerIndex[] }
  | { name: 'crushed'; victims: readonly PlayerIndex[] }
  /** Gracz przebija się kilofem przez zawał. */
  | { name: 'dig'; target: Cell; dir: Dir }
  /** Pies spawacz spawa swoją broń (`own`) z leżącą na ziemi (`from`): powstaje `into`. */
  | { name: 'weld'; own: WeaponKind; from: WeaponKind; into: WeaponKind }
  /** Na początku walki w ciemności podpala potwora, a ten na początku każdej swojej tury płonie. */
  | { name: 'ignite' }
  | { name: 'burn' }
  /** Gracz zapala świecę od kręgu na starcie, od pochodni, od świecy innego gracza albo czarami. */
  | { name: 'relight' }
  /** Gracz odzyskuje życie przy źródle albo na starcie; kto się tam doczołgał, wstaje. */
  /** `rising` – uzdrowiony leżał na ziemi, więc jeszcze z niej wstaje. */
  | { name: 'heal'; rising?: boolean }
  /** Kto odzyskał siły na ziemi, na początku swojej tury wstaje. */
  | { name: 'rise' }
  /** Gracz stoi w teleporcie i wybiera na mapie, z którego innego wyjdzie. */
  | { name: 'portal'; options: readonly Cell[]; choice: number }
  | { name: 'portalIn'; to: Cell }
  | { name: 'portalOut' }
  /** Tura potworów: ujawnione potwory przechodzą na inne ciemne pola. */
  | { name: 'prowl'; moves: readonly Prowl[] }

export type PhaseName = Phase['name']

/** Krótkie podpowiedzi, które nie zmieniają stanu gry (np. „nie masz już ruchów"). */
export type NoticeCode =
  | 'rubble'
  | 'mapEnd'
  | 'noMoves'
  | 'confirmEnd'
  | 'inventoryFull'
  | 'needKey'
  | 'keyNeedsChest'
  | 'pickedKey'
  | 'pickedWeapon'
  | 'pickedSpell'
  | 'spellNeedsFoe'
  | 'noVictim'
  | 'curseLaid'
  | 'victimDown'
  | 'alreadyHealing'
  | 'cursed'
  | 'batHealed'
  | 'fencing'
  | 'noGrip'
  | 'terror'
  | 'scareGone'
  | 'candleLit'
  | 'healed'
  | 'portalAsleep'
  | 'glowing'
  | 'bossDrank'
  | 'dropped'
  | 'nothingToDrop'
  | 'scoutSpent'
  | 'scoutWhere'
  | 'scouted'
  | 'lured'
  | 'flyTired'
  | 'flyAlone'
  | 'perched'
  | 'crawlSpent'
  | 'crawlBlocked'
  | 'crawlUnder'
  | 'crawlStay'
  | 'crawlHealed'
  | 'notHungry'
  | 'hungover'
  | 'noPrey'
  | 'spared'
  | 'looted'
  | 'calmed'
  | 'mounted'
  | 'dismounted'
  | 'hornSpent'
  | 'hornTired'
  | 'rideDark'
  | 'buried'
  | 'buryWhere'
  | 'buryHoly'
  | 'buryFoe'
  | 'burySpent'
  | 'digTired'
  | 'dugOut'
  | 'welded'
  | 'lockedOut'
  | 'silenced'
  | 'hexNeedsScroll'
  | 'echoEmpty'
  | 'echoNeedsFoe'
  | 'noHexVictim'
  | 'lockLost'
  | 'lockLaid'
  | 'slowLaid'
  | 'disarmLaid'
  | 'silenceLaid'
  | 'possessing'
  | 'unpossessed'

export interface GameState {
  rng: number
  /** Stała liczba tej rozgrywki: rozmieszcza w lochu to, co nie wpływa na zasady. */
  salt: number
  world: World
  tiles: Tiles
  /** Od jednego do ośmiu graczy, w kolejności tur. */
  players: readonly Player[]
  /** Którym graczem kieruje komputer; null, gdy wszystkimi kierują ludzie przy tym samym komputerze. */
  bot: PlayerIndex | null
  current: PlayerIndex
  movesLeft: number
  /** Trwa tura potworów; po każdej walce sprawdzamy, czy ktoś jeszcze nie został zaatakowany. */
  prowling: boolean
  /** Ile skrzyń i których potworów gracze już odkryli. */
  met: Readonly<Partial<Record<Encounter, number>>>
  /** Pole, na którym Szamanka ostatnio wzbudziła światło; gaśnie z końcem jej tury. Świeci ono i osiem pól wokół. */
  glow: Cell | null
  /** Miejsca w plecaku ze zwojami, których Czarna dama użyła już w tej walce. */
  spent: readonly number[]
  /** Czy w tej walce Łowca wbił już sobie gwóźdź. Następny przebija dłoń na wylot. */
  nailed: boolean
  /** Potwór, z którym trwa walka, jest oślepiony: w następnym ciosie spudłuje. */
  blinded: boolean
  /** Czy Papug zaglądał już w tej turze w ciemność. */
  scouted: boolean
  /** Druga pula ruchów Wernyhory: z siodła – te, które zostały mu na piechotę, a pieszo – ruchy zeberopodobnego. */
  spare: number
  /** Ile razy w tej turze zadął w róg i czy już coś zasypał. */
  horns: number
  buried: boolean
  /** Czy Kmicic w tej turze już się doczołgał do zdrowia: drugi raz ruchów za to nie dostanie. */
  revived: boolean
  /** Zaklęcia, których ktoś użył w tej grze: z tej puli krasnal wyciąga je w walce. */
  used: Readonly<Record<SpellKind, number>>
  /** Gracz, który siedzi teraz w cudzym ciele: turę ma ofiara (`current`), ale kieruje nią on. */
  possessed: PlayerIndex | null
  /** Ruchy, które czekają na krasnala w jego własnym ciele. */
  reserve: number
  phase: Phase
  /** Rośnie przy każdej zmianie etapu – po nim poznajemy spóźnione odliczania. */
  phaseId: number
  notice: { code: NoticeCode; id: number } | null
}

export type Action =
  /** `players` – ilu ludzi zagra na zmianę przy tym komputerze; bez tej liczby gra się z botem. */
  | { type: 'start'; players?: number }
  /** Następny gracz siedzi już przy komputerze. */
  | { type: 'ready' }
  /** Po finale: nowa gra w tym samym świecie (`again`) albo powrót na ekran tytułowy. */
  | { type: 'restart'; seed: number; again: boolean }
  | { type: 'aimHero'; hero: HeroKind }
  | { type: 'pickHero' }
  | { type: 'setWorld'; world: World }
  /** Świat ustawiony: gra rusza. */
  | { type: 'enterWorld' }
  /** Pomija przedstawienie postaci. */
  | { type: 'skip' }
  | { type: 'face'; dir: Dir }
  /** Gracz dostrzegł zjawę, zanim ta zaatakowała. */
  | { type: 'spot' }
  /** Gracz przekracza próg po stronie `dir`, a leżąc – czołga się tam, gdzie patrzy. */
  | { type: 'forward'; dir?: Dir }
  | { type: 'rotate'; step: 1 | -1 }
  | { type: 'switchCard'; card: number }
  | { type: 'placeTile' }
  | { type: 'aimPortal'; index: number }
  | { type: 'travel' }
  | { type: 'dodgeKey'; key: string }
  | { type: 'dodgeRelease'; key: string }
  | { type: 'roll' }
  | { type: 'interact' }
  /** Otwiera wybór rzeczy do wyrzucenia, a potem wyrzuca tę o podanym numerze (patrz `belongingsOf`). */
  | { type: 'openPack' }
  | { type: 'dropItem'; index: number }
  | { type: 'useKey' }
  /** Papug zagląda w ciemność, na którą patrzy, i leci na ramię innego gracza. */
  | { type: 'scout' }
  | { type: 'fly' }
  /** Wernyhora dmie w róg albo zsiada, a z siodła zasypuje pole za sobą. */
  | { type: 'horn' }
  | { type: 'bury' }
  /** Krasnal otwiera księgę klątw. */
  | { type: 'grimoire' }
  /** Klawisz wykończeniówki; `overlap` (0–1) – jaka jego część była w polu na środku. */
  | { type: 'finishKey'; key: string; overlap: number }
  /** Łowca zmienia się w bestię, a jako bestia – wybiera ofiarę. */
  | { type: 'beast' }
  /** Łowca wbija gwóźdź w dłoń. */
  | { type: 'nail' }
  /** Bestia zabiera ofierze rzecz o tym numerze (patrz `belongingsOf`). */
  | { type: 'takeLoot'; index: number }
  | { type: 'swapWeapon'; slot: number }
  | { type: 'cancel' }
  | { type: 'useItem'; slot: number }
  /** Gracz skończył rysować znak zaklęcia; punkty są w jednostkach znaku (patrz `spells.ts`). */
  | { type: 'drawSpell'; stroke: readonly (readonly [number, number])[] }
  | { type: 'endTurn' }
  | { type: 'phaseEnd'; phaseId: number }
