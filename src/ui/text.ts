import { FEAR_MAX } from '../game/config.ts'
import type { NoticeCode, TileKind, TileShape } from '../game/types.ts'

export const KIND_NAMES: Record<TileKind, string> = {
  corridor: 'Korytarz',
  chamber: 'Komnata',
}

export const SHAPE_NAMES: Record<TileShape, string> = {
  straight: 'prosto',
  left: 'skręt w lewo',
  right: 'skręt w prawo',
  cross: 'skrzyżowanie',
  fork: 'rozdroże',
}

export const NOTICES: Record<NoticeCode, string> = {
  wall: 'Tu jest ściana. Obróć się w inną stronę.',
  rubble: 'Przejście jest zawalone.',
  noMoves: 'Nie masz już ruchów. Oddaj turę klawiszem T.',
  confirmEnd: 'Masz jeszcze ruchy! Naciśnij T drugi raz, żeby oddać turę.',
  inventoryFull: 'Ekwipunek jest pełny.',
  needKey: 'Skrzynia jest zamknięta. Potrzebujesz klucza.',
  keyNeedsChest: 'Klucz pasuje do skrzyni skarbów. Szukaj jej w komnatach.',
  pickedKey: 'Klucz ląduje w kieszeni.',
  candleLit: 'Świeca znów płonie. Uważaj na wiatr.',
  terror: 'Totalny lęk! Każdy ruch w ciemności zabierze Ci teraz życie. Szukaj światła.',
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
