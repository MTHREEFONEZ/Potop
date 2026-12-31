import { CRAWL_STEPS, FEAR_MAX } from '../game/config.ts'
import type { HeroKind, ItemKind, MonsterKind, NoticeCode, TileForm, TileKind, WeaponKind, Wonder } from '../game/types.ts'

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
      { name: 'Czołganie', text: `Powalony czołga się do ${CRAWL_STEPS} pól, nawet pod potworem. Na polu uzdrowienia wstaje zdrowy.` },
      { name: 'Fechmistrz', text: 'Z mieczem zamiast świecy trzyma drugi. Do każdego ataku dorzuca kostkę k4.' },
    ],
  },
  szamanka: {
    name: 'Szamanka',
    skills: [
      { name: 'Wróżba', text: 'W ciemności widzi dwie płytki naraz i sama wybiera, którą położy przed sobą.' },
      { name: 'Magia światła', text: 'Sama zapala świecę (E). Raz na turę rozświetla swoje pole i 8 wokół (F).' },
    ],
  },
}

/** Nazwa przedmiotu i ta sama nazwa po słowie „podnieś". */
export const ITEM_NAMES: Record<ItemKind, { name: string; take: string }> = {
  key: { name: 'Klucz', take: 'klucz' },
  pain: { name: 'Zaklęcie bólu', take: 'zaklęcie bólu' },
  daggers: { name: 'Sztylety', take: 'sztylety' },
  sword: { name: 'Miecz', take: 'miecz' },
  axe: { name: 'Topór', take: 'topór' },
}

/** Napis przy ciosie gracza, zależnie od broni w ręce. */
export const STRIKE_NAMES: Record<WeaponKind | 'knife', string> = {
  knife: 'Dźgasz nożem!',
  daggers: 'Tniesz sztyletem!',
  sword: 'Tniesz mieczem!',
  axe: 'Rąbiesz toporem!',
}

interface MonsterText {
  name: string
  short: string
  banner: string
  /** Pierwsze spotkanie, kolejne i takie, w którym to potwór przyszedł do gracza. */
  first: string
  again: string
  ambush: string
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
    of: 'biesa',
    rolls: 'Bies rzuca swoją kostką…',
    strikes: 'Bies szarżuje!',
    strikeDetail: 'Pochyla rogi i wali łapą z góry.',
    missDetail: 'Pazury ryją kamień tuż obok ciebie.',
    hitDetail: 'Łapa biesa trafia.',
    dead: 'Bies pokonany!',
  },
}

export const NOTICES: Record<NoticeCode, string> = {
  rubble: 'Przejście jest zawalone.',
  noMoves: 'Nie masz już ruchów. Oddaj turę klawiszem T.',
  confirmEnd: 'Masz jeszcze ruchy! Naciśnij T drugi raz, żeby oddać turę.',
  inventoryFull: 'Plecak jest pełny.',
  needKey: 'Skrzynia jest zamknięta. Klucz nosi szkielet klucznik.',
  keyNeedsChest: 'Klucz pasuje do skrzyni skarbów. Szukaj jej w komnatach.',
  pickedKey: 'Klucz ląduje w kieszeni.',
  pickedWeapon: 'Broń w garści: od teraz zadajesz większe obrażenia.',
  pickedSpell: 'Zaklęcie w plecaku. Dorzucisz je, gdy twój cios ogłuszy potwora.',
  spellNeedsFoe: 'Zaklęcie rzuca się w walce, zaraz po celnym ciosie.',
  candleLit: 'Świeca znów płonie. Uważaj na wiatr.',
  healed: 'Rany się zasklepiają. Masz znów pełne życie.',
  portalAsleep: 'Teleport śpi. Obudzi go drugi teleport, gdy go odkryjecie.',
  terror: 'Totalny lęk! Rzuty słabną o 1, a panika rośnie. Szukaj światła i wypatruj wykrzyknika.',
  fencing: 'Dwa miecze w dłoniach, a świeca odłożona. Dorzucasz teraz kostkę k4.',
  glowing: 'Ogniki rozświetlają to pole i osiem wokół do końca twojej tury.',
  glowSpent: 'Światło już płonie. Następne wzbudzisz w kolejnej turze.',
  crawlSpent: 'Brak sił na dalsze czołganie. Oddaj turę klawiszem T.',
  crawlBlocked: 'Tam się nie doczołgasz. Wybierz odkryte przejście.',
  crawlUnder: 'Za mało sił, żeby wyczołgać się spod potwora.',
  crawlStay: 'Potwór stoi nad tobą! Najpierw się spod niego wyczołgaj.',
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
