import { BAYONET, BURN, BEAST_KILLS, CRAWL_STEPS, CURSE, FEAR_MAX, HANGOVER, HERO_RULES, MONSTERS, PERCH_HEAL, RIDE, RUBBLE, SHOT_DAMAGE, SLOWNESS, SPELL_TIME_BONUS, SPELLS } from '../game/config.ts'
import type { Wielded } from '../game/reducer.ts'
import type { Cell, DungeonSize, HeroKind, HexKind, ItemKind, Lighting, MonsterKind, NoticeCode, Prowling, SpellKind, TileForm, TileKind, Wonder } from '../game/types.ts'

export const KIND_NAMES: Record<TileKind, string> = {
  corridor: 'Korytarz',
  chamber: 'Komnata',
}

export const FORM_NAMES: Record<TileForm, string> = {
  straight: 'na wprost',
  corner: 'zakręt',
  fork: 'rozdroże',
  cross: 'skrzyżowanie',
}

export const WONDER_NAMES: Record<Wonder, string> = {
  spring: 'źródło uzdrowienia',
  portal: 'teleport w ścianie',
}

/** Postacie i ich dwie umiejętności. */
export const HERO_TEXT: Record<HeroKind, { name: string; skills: readonly { name: string; text: string }[] }> = {
  kmicic: {
    name: 'Kmicic',
    skills: [
      { name: 'Czołganie', text: `Powalony czołga się po ${CRAWL_STEPS} pola na turę, nawet pod potworem. Na polu uzdrowienia wstaje zdrowy.` },
      { name: 'Fechmistrz', text: 'Z mieczem zamiast świecy trzyma drugi. Do każdego ataku dorzuca kostkę k4.' },
    ],
  },
  szamanka: {
    name: 'Szamanka',
    skills: [
      { name: 'Wróżba', text: 'W ciemności widzi dwie płytki naraz i sama wybiera, którą położy przed sobą.' },
      { name: 'Magia światła', text: 'Sama zapala świecę (E). Bezbłędne uniki rozświetlają korytarze wokół i oślepiają potwora: jego następny cios to pudło.' },
    ],
  },
  dama: {
    name: 'Czarna dama',
    skills: [
      { name: 'Widmo', text: 'Przenika przez mur i zawał, jeśli zaraz za nimi leży odkryta płytka.' },
      { name: 'Nieskończona udręka', text: `Cztery zwoje i jedna broń, byle nie topór. Ma kostkę ✕✕12, a zwoje raniące nie znikają: każdy działa raz na walkę i dodaje ${SPELL_TIME_BONUS / 1000} s.` },
    ],
  },
  lowca: {
    name: 'Łowca Bestii',
    skills: [
      { name: 'Egzorcyzm czasoprzestrzenny', text: 'Gwóźdź w dłoni (E) cofa czas i rzut. Drugi w tej samej walce przebija ją: −1 do rzutu i jedna broń mniej.' },
      { name: 'Łowy', text: `Przy rannym z 1 życiem albo po ${BEAST_KILLS} zwycięstwach zmienia się w bestię (F): kostka ✕✕2233 zamiast broni. Potem ma kaca przez ${HANGOVER} tury.` },
    ],
  },
  papug: {
    name: 'Papug',
    skills: [
      { name: 'Pistolet z bagnetem', text: `Po bezbłędnych unikach strzela w nogę (−${SHOT_DAMAGE}), a po szybszej sekwencji drugi raz. Broń osadzona na bagnecie liczy się ×${BAYONET}.` },
      { name: 'Ptasie sztuczki', text: `Raz na turę zagląda w ciemność i mąci potworowi w głowie (F). Za całą turę leci na ramię gracza: +${PERCH_HEAL} życia (R).` },
    ],
  },
  wernyhora: {
    name: 'Wernyhora',
    skills: [
      { name: 'Jazda na zeberopodobnym', text: `Dmie w róg (F) i dosiada wierzchowca: ${RIDE.moves} ruchów po odkrytych płytkach, ale bez odkrywania. Pieszo ma tylko ${HERO_RULES.wernyhora.moves}.` },
      { name: 'Gruz', text: `Z siodła zasypuje pole, z którego przyjechał (R). Kto tam stoi, traci ${RUBBLE.damage} życia i ucieka, a potem trzeba tam kopać.` },
    ],
  },
  spawacz: {
    name: 'Pies spawacz',
    skills: [
      { name: 'Spawanie', text: 'Nosi jedną broń, ale spawa dwie takie same (E): ze sztyletów robi miecz, z mieczy topór, a z toporów miecz rozpierdolu: +5.' },
      { name: 'Magiczna spawarka', text: `Nie zna strachu. W ciemności opuszcza maskę i widzi na zielono (F). Potwora odkrytego po ciemku podpala: −1 życia przez ${BURN.turns} jego tury.` },
    ],
  },
  krasnal: {
    name: 'Krasnal',
    skills: [
      { name: 'Echo zaklęć', text: 'W walce może za 1 ruch powtórzyć zaklęcie, które ktoś już rzucił w tej grze. Każde rzucone zostawia jedno echo.' },
      { name: 'Księga klątw', text: 'Raz na turę rzuca klątwę (F): spowolnienie, rozbrojenie albo opętanie. Potyka się jednak o brodę i potwór zawsze trafia go pierwszy.' },
    ],
  },
}

/** Klątwy: kłódka utopca i cztery z księgi krasnala. */
export const HEX_TEXT: Record<HexKind, { name: string; short: string; text: string; ask: string; banner: string; mark: string }> = {
  lock: { name: 'Kłódka', short: 'Bez zwojów i umiejętności.', text: 'Zamyka zwoje i umiejętności postaci, dopóki nie zdejmie jej uzdrowienie.', ask: 'Kogo zamykasz na kłódkę?', banner: 'KŁÓDKA!', mark: 'Kłódka: żadnych zwojów ani umiejętności postaci. Zdejmie ją uzdrowienie' },
  slow: { name: 'Spowolnienie', short: `Ma o ${SLOWNESS} ruchy mniej.`, text: `Zabiera ${SLOWNESS} ruchy na całą następną turę. Ofiarę wybiera los: im bliżej, tym chętniej.`, ask: 'Kogo spowalniasz?', banner: 'SPOWOLNIENIE!', mark: `Spowolnienie: o ${SLOWNESS} ruchy mniej w najbliższej turze` },
  disarm: { name: 'Rozbrojenie: broń', short: 'Broń nic nie doda do ciosu.', text: 'Przez następną turę ofiary jej broń nic nie dodaje do ciosów.', ask: 'Komu psujesz broń?', banner: 'ROZBROJENIE!', mark: 'Rozbrojenie: broń nic nie dodaje do ciosu w najbliższej turze' },
  silence: { name: 'Rozbrojenie: zwoje', short: 'Nie odczyta żadnego zwoju.', text: 'Przez następną turę ofiara nie odczyta ani jednego zwoju.', ask: 'Komu mieszasz litery w zwojach?', banner: 'ZWOJE MILCZĄ!', mark: 'Zwoje milczą: w najbliższej turze żadnego nie odczytasz' },
  possess: { name: 'Opętanie', short: 'Zagrasz całą turę w tym ciele.', text: 'Grasz całą turę w cudzym ciele. W walce zawsze pudłuje, a po pierwszym ciosie ucieka.', ask: 'W kogo wchodzisz?', banner: 'OPĘTANIE!', mark: 'Opętanie: tym ciałem rusza krasnal' },
}

/** Gdzie na mapie leży pole: „3 w górę, 2 w prawo". */
export function wayTo(from: Cell, to: Cell): string {
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const parts = [dy !== 0 && `${Math.abs(dy)} w ${dy < 0 ? 'górę' : 'dół'}`, dx !== 0 && `${Math.abs(dx)} w ${dx < 0 ? 'lewo' : 'prawo'}`]
  return parts.filter(Boolean).join(', ')
}

/** Nazwa przedmiotu i ta sama nazwa po słowie „podnieś". */
export const ITEM_NAMES: Record<ItemKind, { name: string; take: string }> = {
  key: { name: 'Klucz', take: 'klucz' },
  pain: { name: 'Zaklęcie bólu', take: 'zaklęcie bólu' },
  death: { name: 'Czar śmierci', take: 'czar śmierci' },
  healing: { name: 'Zwój ozdrowienia', take: 'zwój ozdrowienia' },
  daggers: { name: 'Sztylety', take: 'sztylety' },
  sword: { name: 'Miecz', take: 'miecz' },
  axe: { name: 'Topór', take: 'topór' },
  wrecker: { name: 'Miecz rozpierdolu', take: 'miecz rozpierdolu' },
}

/** Co zaklęcie zrobi w walce. */
export const spellEffect = (spell: SpellKind): string => (spell === 'healing' ? 'odlot do źródła' : `−${SPELLS[spell].damage}`)

/** Do czego służy rzecz z plecaka: krótki opis na karcie pod klawiszem H. */
export function itemUse(item: ItemKind, fighting: boolean): string {
  switch (item) {
    case 'key':
      return 'do skrzyni'
    case 'pain':
      return fighting ? 'po celnym ciosie' : 'tylko w walce'
    case 'death':
      return fighting ? 'po celnym ciosie' : 'udręka dla rywala'
    case 'healing':
      return fighting ? 'po celnym ciosie' : 'lot do źródła'
    default:
      return ''
  }
}

/** Napis przy ciosie gracza, zależnie od broni w ręce. */
export const STRIKE_NAMES: Record<Exclude<Wielded, 'claws'>, string> = {
  knife: 'Dźgasz nożem!',
  lance: 'Przebijasz lancą!',
  pick: 'Łupiesz kilofem!',
  torch: 'Przypalasz spawarką!',
  wrecker: 'TOTALNY ROZPIERDOL!',
  daggers: 'Tniesz sztyletem!',
  sword: 'Tniesz mieczem!',
  axe: 'Rąbiesz toporem!',
  pistol: 'Kłujesz bagnetem!',
  'pistol-daggers': 'Dźgasz potrójnym bagnetem!',
  'pistol-sword': 'Tniesz mieczem na bagnecie!',
  'pistol-axe': 'Rąbiesz toporem na bagnecie!',
  'pistol-wrecker': 'Rozpierdol na bagnecie!',
}

/** Bestia bije łapami, a broń nic jej wtedy nie daje. */
export const BEAST_STRIKE = 'Rozszarpujesz pazurami!'

/** Czarna dama bez broni drapie. */
export const GHOST_STRIKE = 'Rozdzierasz pazurami!'

/** Ustawienia świata; `turn` to dopisek w turze potworów. */
export const PROWLING_TEXT: Record<Prowling, { name: string; text: string; turn: string }> = {
  still: { name: 'Statyczne', text: 'Nie ruszają się z miejsca.', turn: 'Czekają' },
  restless: { name: 'Niespokojne', text: 'Krążą po ciemnych korytarzach, do 4 pól na turę.', turn: 'Krążą po ciemnych korytarzach' },
  bloodthirsty: { name: 'Żądne krwi', text: 'Gonią gracza, który stoi na nogach, do 8 pól na turę.', turn: 'Gonią tego, kto stoi na nogach' },
}

export const LIGHTING_TEXT: Record<Lighting, { name: string; text: string }> = {
  dark: { name: 'Ciemność', text: 'Pochodnie płoną tylko tam, gdzie zaczynasz.' },
  dungeon: { name: 'Loch', text: 'Większość lochu tonie w mroku, światło trafia się czasem.' },
  tour: { name: 'Trasa turystyczna', text: 'Światło pali się w ponad połowie miejsc.' },
  exhibition: { name: 'Wystawa', text: 'Pochodnie płoną wszędzie.' },
}

export const SIZE_TEXT: Record<DungeonSize, { name: string }> = {
  normal: { name: 'Zwykły' },
  double: { name: 'Dwa razy większy' },
}

interface MonsterText {
  name: string
  short: string
  banner: string
  /** Pierwsze spotkanie, kolejne i takie, w którym to potwór przyszedł do gracza. */
  first: string
  again: string
  ambush: string
  /** Bestia, w którą zmienił się Łowca, dopadła potwora. */
  hunt: string
  /** Kto atakuje: „Kolej …". */
  of: string
  rolls: string
  strikes: string
  strikeDetail: string
  missDetail: string
  hitDetail: string
  dead: string
}

export const MONSTER_TEXT: Record<MonsterKind, MonsterText> = {
  rat: {
    name: 'Agresywny szczur',
    short: 'szczur',
    banner: 'SZCZUR!',
    first: 'Atakuje cię szczur!',
    again: 'Szczur znów atakuje!',
    ambush: 'Szczur cię dopadł!',
    hunt: 'Dopadasz szczura!',
    of: 'szczura',
    rolls: 'Szczur rzuca swoją kostką…',
    strikes: 'Szczur skacze!',
    strikeDetail: 'Rzuca się na ciebie ze sztyletami.',
    missDetail: 'Szczur kłapie zębami w powietrze.',
    hitDetail: 'Szczur trafia.',
    dead: 'Szczur pokonany!',
  },
  keeper: {
    name: 'Szkielet klucznik',
    short: 'klucznik',
    banner: 'KLUCZNIK!',
    first: 'Atakuje cię klucznik!',
    again: 'Klucznik znów atakuje!',
    ambush: 'Klucznik cię dopadł!',
    hunt: 'Dopadasz klucznika!',
    of: 'klucznika',
    rolls: 'Klucznik rzuca swoją kostką…',
    strikes: 'Klucznik uderza!',
    strikeDetail: 'Zamachuje się pękiem kluczy.',
    missDetail: 'Klucze dzwonią tuż obok ucha.',
    hitDetail: 'Pęk kluczy trafia.',
    dead: 'Klucznik pokonany!',
  },
  swordsman: {
    name: 'Szkielet z mieczem',
    short: 'szkielet',
    banner: 'SZKIELET!',
    first: 'Atakuje cię szkielet!',
    again: 'Szkielet znów atakuje!',
    ambush: 'Szkielet cię dopadł!',
    hunt: 'Dopadasz szkielet!',
    of: 'szkieleta',
    rolls: 'Szkielet rzuca swoją kostką…',
    strikes: 'Szkielet tnie!',
    strikeDetail: 'Zardzewiały miecz świszczy w powietrzu.',
    missDetail: 'Miecz krzesze iskry na murze.',
    hitDetail: 'Miecz trafia.',
    dead: 'Szkielet pokonany!',
  },
  axeman: {
    name: 'Topornik',
    short: 'topornik',
    banner: 'TOPORNIK!',
    first: 'Atakuje cię topornik!',
    again: 'Topornik znów atakuje!',
    ambush: 'Topornik cię dopadł!',
    hunt: 'Dopadasz topornika!',
    of: 'topornika',
    rolls: 'Topornik rzuca swoją kostką…',
    strikes: 'Topornik rąbie!',
    strikeDetail: 'Ciężki topór spada z góry.',
    missDetail: 'Topór wbija się w podłogę.',
    hitDetail: 'Topór trafia.',
    dead: 'Topornik pokonany!',
  },
  bies: {
    name: 'Młody bies',
    short: 'bies',
    banner: 'BIES!',
    first: 'Atakuje cię młody bies!',
    again: 'Bies znów atakuje!',
    ambush: 'Bies cię dopadł!',
    hunt: 'Dopadasz biesa!',
    of: 'biesa',
    rolls: 'Bies rzuca swoją kostką…',
    strikes: 'Bies szarżuje!',
    strikeDetail: 'Pochyla poroże i wali łapą z góry.',
    missDetail: 'Pazury ryją kamień tuż obok ciebie.',
    hitDetail: 'Łapa biesa trafia.',
    dead: 'Bies pokonany!',
  },
  licho: {
    name: 'Licho, co nigdy nie śpi',
    short: 'licho',
    banner: 'LICHO!',
    first: 'Atakuje cię licho!',
    again: 'Licho znów atakuje!',
    ambush: 'Licho cię dopadło!',
    hunt: 'Dopadasz licho!',
    of: 'licha',
    rolls: 'Licho rzuca swoją kostką…',
    strikes: 'Licho sięga po ciebie!',
    strikeDetail: 'Szarpie się i wyciąga długie palce.',
    missDetail: 'Pazury drżą tuż przed twoją twarzą.',
    hitDetail: 'Kościste palce trafiają.',
    dead: 'Licho wreszcie zasnęło!',
  },
  wapierz: {
    name: 'Wąpierz',
    short: 'wąpierz',
    banner: 'WĄPIERZ!',
    first: 'Atakuje cię wąpierz!',
    again: 'Wąpierz znów atakuje!',
    ambush: 'Wąpierz cię dopadł!',
    hunt: 'Dopadasz wąpierza!',
    of: 'wąpierza',
    rolls: 'Wąpierz rzuca swoją kostką…',
    strikes: 'Wąpierz pikuje!',
    strikeDetail: 'Spada na ciebie na poszarpanych skrzydłach.',
    missDetail: 'Skrzydła łopoczą tuż nad twoją głową.',
    hitDetail: 'Szpony wąpierza trafiają.',
    dead: 'Wąpierz pokonany!',
  },
  utopiec: {
    name: 'Utopiec',
    short: 'utopiec',
    banner: 'UTOPIEC!',
    first: 'Z kałuży wyłazi utopiec!',
    again: 'Utopiec znów wynurza się z kałuży!',
    ambush: 'Utopiec cię dopadł!',
    hunt: 'Dopadasz utopca!',
    of: 'utopca',
    rolls: 'Utopiec rzuca swoją kostką…',
    strikes: 'Utopiec wyskakuje!',
    strikeDetail: 'Wyciąga płetwiaste łapy, żeby wciągnąć cię pod wodę.',
    missDetail: 'Łapy chlapią tylko błotem.',
    hitDetail: 'Łapy utopca zaciskają się na tobie.',
    dead: 'Utopiec pokonany!',
  },
  zeber: {
    name: 'Zeber',
    short: 'ZEBER',
    banner: 'ZEBER!',
    first: 'Zeber zamyka wyjścia!',
    again: 'Zeber znów cię więzi!',
    ambush: 'Zeber cię dopadł!',
    hunt: 'Dopadasz Zebera!',
    of: 'Zebera',
    rolls: 'Zeber rzuca swoją kostką…',
    strikes: 'Zeber się rzuca!',
    strikeDetail: 'Rozwiera dziób i spada szponami z góry.',
    missDetail: 'Dziób kłapie tuż przy twojej twarzy.',
    hitDetail: 'Szpony Zebera rozdzierają ciało.',
    dead: 'Zeber pokonany!',
  },
}

/** Punkty zwycięstwa po polsku, z przecinkiem. */
export const pointsText = (points: number): string => String(points).replace('.', ',')

export const NOTICES: Record<NoticeCode, string> = {
  rubble: 'Przejście jest zawalone.',
  mapEnd: 'Dalej nie ma już nic. Cały loch jest odkryty.',
  noMoves: 'Nie masz już ruchów. Oddaj turę klawiszem T.',
  confirmEnd: 'Masz jeszcze ruchy! Naciśnij T drugi raz, żeby oddać turę.',
  inventoryFull: 'Nie masz na to miejsca. Klawiszem G wyrzucisz coś na ziemię bez straty ruchu.',
  needKey: 'Skrzynia jest zamknięta. Klucz nosi szkielet klucznik.',
  keyNeedsChest: 'Klucz pasuje do skrzyni skarbów. Szukaj jej w komnatach.',
  pickedKey: 'Klucz ląduje w kieszeni.',
  pickedWeapon: 'Broń w garści: od teraz zadajesz większe obrażenia.',
  pickedSpell: 'Zaklęcie w plecaku. W walce rzucisz je, gdy twój cios ogłuszy potwora.',
  spellNeedsFoe: 'To zaklęcie rzuca się tylko w walce, zaraz po celnym ciosie.',
  noVictim: 'Czar śmierci nie ma kogo dosięgnąć: nikt inny nie stoi na nogach.',
  curseLaid: `Czar śmierci dosięgnął innego gracza. Udręka co turę zabierze mu kolejne ${CURSE.bite} życia.`,
  victimDown: 'Czar śmierci powalił innego gracza na ziemię.',
  alreadyHealing: 'Jesteś już w miejscu uzdrowienia. Wystarczy klawisz E.',
  cursed: `Udręka co turę zabiera ci ${CURSE.bite} życia. Zdejmiesz ją przy źródle albo na starcie.`,
  batHealed: 'Znów masz własne ciało: zdrowe i wolne od klątw i strachu.',
  candleLit: 'Świeca znów płonie. Uważaj na wiatr.',
  healed: 'Rany się zasklepiają, a klątwy znikają. Masz pełne życie.',
  portalAsleep: 'Teleport śpi. Obudzi go drugi teleport, gdy go odkryjecie.',
  terror: 'Totalny lęk! Rzuty słabną o 1, a panika rośnie. Szukaj światła i wypatruj wykrzyknika.',
  fencing: 'Dwa miecze w dłoniach, a świeca odłożona. Dorzucasz teraz kostkę k4.',
  noGrip: 'Topór przelatuje ci przez palce. Jest za ciężki dla ducha.',
  glowing: 'Ogniki rozświetlają to pole i osiem wokół do końca twojej tury.',
  bossDrank: `Zeber chłepcze krew z ziemi i odzyskuje siły: +${MONSTERS.zeber.drinks} życia.`,
  dropped: 'Rzecz leży na ziemi. Może ją podnieść każdy.',
  nothingToDrop: 'Nie masz czego wyrzucić.',
  scoutSpent: 'Gardło wysiadło. Następny raz zaskrzeczysz w kolejnej turze.',
  scoutWhere: 'Stań przodem do ciemnego przejścia, a zajrzysz tam bez wchodzenia.',
  scouted: 'Nowe pole odkryte, a ty nawet tam nie wchodzisz.',
  lured: 'Potwór zgłupiał od skrzeczenia: w najbliższej turze potworów się nie ruszy.',
  flyTired: 'Lot na czyjeś ramię zajmuje całą turę. Musisz mieć wszystkie ruchy.',
  flyAlone: 'Nie ma na czyim ramieniu usiąść.',
  perched: `Siedzisz wygodnie na ramieniu, a gospodarz odzyskuje ${PERCH_HEAL} życia.`,
  crawlSpent: 'Brak sił na dalsze czołganie. Oddaj turę klawiszem T.',
  crawlBlocked: 'Tam się nie doczołgasz. Wybierz odkryte przejście.',
  crawlUnder: 'Za mało sił, żeby wyczołgać się spod potwora.',
  crawlStay: 'Potwór stoi nad tobą! Najpierw się spod niego wyczołgaj.',
  notHungry: `Bestia śpi. Obudzi ją gracz, któremu zostało 1 życie, albo ${BEAST_KILLS} pokonanych przeciwników.`,
  noPrey: 'Bestia nie czuje niczyjej krwi. Odkryj potwora albo poczekaj na rannego gracza.',
  spared: 'Tego gracza bestia już rozszarpała. Zapoluje na niego znowu, gdy się uzdrowi.',
  hungover: `Kac bestii trzyma przez ${HANGOVER} tury. Dopiero potem zmienisz się znowu.`,
  looted: 'Łup zabrany. Bestia nasycona, znów masz ludzkie ciało.',
  calmed: 'Bestia się uspokoiła. Znów masz ludzkie ciało i kaca.',
  crawlHealed: 'Rany zasklepione! Stoisz na nogach i w następnej turze ruszasz do boju.',
  mounted: `Siedzisz na zeberopodobnym: ${RIDE.moves} ruchów po odkrytych płytkach. F – zsiądź, R – zasyp pole za sobą.`,
  dismounted: `Znów stoisz na własnych nogach. Pieszo masz najwyżej ${HERO_RULES.wernyhora.moves} ruchy na turę.`,
  hornSpent: 'Zeberopodobny odpoczywa. Zadmiesz w róg w następnej turze.',
  hornTired: 'W róg dmie się na początku tury, zanim zrobisz pierwszy krok.',
  rideDark: 'Zeberopodobny nie wejdzie w nieznane. Zsiądź klawiszem F, żeby odkrywać.',
  rideRubble: 'Z siodła nie da się kopać. Najpierw zsiądź klawiszem F.',
  buried: 'Strop runął. Kto zechce tamtędy przejść, musi złapać za kilof.',
  buryWhere: 'Zasypiesz tylko pole, z którego przed chwilą przybiegł zeberopodobny.',
  buryHoly: 'Krąg, źródło i teleport trzyma magia. Tego stropu nie ruszysz.',
  buryFoe: 'Na tamtym polu siedzi potwór. Strop ani drgnie.',
  burySpent: 'Jeden strop na turę wystarczy. Następny zawalisz w kolejnej turze.',
  digFailed: `Kilof tylko skrzesał iskry. Gruz ustępuje, gdy na kostce wypadnie co najmniej ${RUBBLE.face}.`,
  digMore: 'Część gruzu ustąpiła. Jeszcze jedno udane uderzenie kilofem.',
  dugOut: 'Przejście odkopane! Droga wolna.',
  welded: 'Zespawane! Z dwóch broni jest jedna, mocniejsza.',
  masked: 'Maska na pysku, spawarka świeci. Widzisz wszystko.',
  unmasked: 'Maska w górę.',
  maskStays: 'Jest ciemno, więc maska zostaje na pysku.',
  lockedOut: 'Kłódka trzyma! Ani zwojów, ani umiejętności postaci, dopóki nie zdejmie jej uzdrowienie.',
  silenced: 'Litery na zwoju tańczą. Do końca tej tury niczego nie odczytasz.',
  hexSpent: 'Księga parzy w palce. Następną klątwę rzucisz w kolejnej turze.',
  noHexVictim: 'Klątwa nie ma na kogo spaść: nikt inny nie stoi na nogach.',
  lockLost: 'Za późno: utopiec zabrał kłódkę ze sobą na dno.',
  lockLaid: 'Kłódka zatrzaśnięta. Puści dopiero przy uzdrowieniu albo gdy ktoś rzuci ją na innego gracza.',
  slowLaid: 'Klątwa przylgnęła do butów: następna tura ofiary będzie krótsza.',
  disarmLaid: 'Broń ofiary stępiała na całą jej następną turę.',
  silenceLaid: 'Litery w zwojach ofiary pomieszały się na całą jej następną turę.',
  possessing: 'Siedzisz w cudzym ciele i masz w nim całą turę. W walce trafiasz tylko powietrze.',
  unpossessed: 'Duch wrócił do własnej brody. To była cała tura.',
  scareGone: 'Zjawa rozwiała się w dymie. Szukaj światła, zanim wróci.',
}

/** Nazwa nastroju dla czytników ekranu i dymka. */
export function fearText(fear: number): string {
  if (fear >= FEAR_MAX) return 'totalny lęk'
  if (fear >= FEAR_MAX * 0.6) return 'przerażenie'
  if (fear >= FEAR_MAX * 0.3) return 'niepokój'
  return 'spokój'
}

/** 1 obrażenie, 2 obrażenia, 5 obrażeń. */
export function damageText(amount: number): string {
  if (amount === 1) return '1 obrażenie'
  return amount >= 2 && amount <= 4 ? `${amount} obrażenia` : `${amount} obrażeń`
}
