import { BAYONET, BEAST_KILLS, CRAWL_STEPS, CURSE, FEAR_MAX, HANGOVER, MONSTERS, PERCH_HEAL, SHOT_DAMAGE, SPELL_TIME_BONUS, SPELLS } from '../game/config.ts'
import type { Wielded } from '../game/reducer.ts'
import type { Cell, HeroKind, ItemKind, Lighting, MonsterKind, NoticeCode, Prowling, SpellKind, TileForm, TileKind, Wonder } from '../game/types.ts'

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
  daggers: 'Tniesz sztyletem!',
  sword: 'Tniesz mieczem!',
  axe: 'Rąbiesz toporem!',
  pistol: 'Kłujesz bagnetem!',
  'pistol-daggers': 'Dźgasz potrójnym bagnetem!',
  'pistol-sword': 'Tniesz mieczem na bagnecie!',
  'pistol-axe': 'Rąbiesz toporem na bagnecie!',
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
