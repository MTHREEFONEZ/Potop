import { currentPlayer, currentTile, isCombat, isScare } from '../game/reducer.ts'
import type { GameState } from '../game/types.ts'
import { PLAYER_LOOKS } from '../render/palette.ts'
import { HEX_TEXT, ITEM_NAMES, MONSTER_TEXT } from './text.ts'

const FINDS = { first: 'staje do walki', again: 'znów staje do walki', ambush: 'odpiera atak', hunt: 'dopada potwora' } as const

/** Co robi teraz gracz, którego oglądamy; bez rodzaju, bo postać może być każda. */
function doing(state: GameState): string {
  const { phase, notice } = state
  switch (phase.name) {
    case 'turnIntro':
      return 'zaczyna turę'
    case 'explore':
      if (notice?.code === 'pickedKey') return 'chowa klucz'
      return state.movesLeft > 0 ? 'rozgląda się' : 'kończy turę'
    case 'choose':
      return 'odkrywa nową płytkę'
    case 'walk':
      return phase.riding ? 'pędzi na zeberopodobnym' : phase.breach ? 'przenika przez mur' : phase.placed ? 'wchodzi w ciemność' : 'idzie dalej'
    case 'event':
      return phase.event === 'chest' ? 'znajduje skrzynię skarbów' : FINDS[phase.meeting]
    case 'dodge':
      return `robi unik ${phase.attack} z ${phase.total}`
    case 'dodgeResult':
      return phase.outcome === 'dodged' ? 'unika ciosu' : 'nie zdąża z unikiem'
    case 'fate':
      return 'waży wynik rzutu'
    case 'nail':
      return phase.through ? 'przebija sobie dłoń i cofa czas' : 'wbija gwóźdź w dłoń i cofa czas'
    case 'morph':
      return phase.into === 'beast' ? 'zmienia się w bestię!' : 'wraca do ludzkiej postaci'
    case 'hunt':
      return 'węszy krew'
    case 'pounce':
      return phase.victim === null ? 'biegnie po krwi do potwora' : 'biegnie po krwi rannego gracza!'
    case 'maul':
      return 'rozszarpuje rannego gracza'
    case 'loot':
      return 'okrada ofiarę'
    case 'playerRoll':
    case 'playerRolling':
      return 'rzuca kostką'
    case 'playerStrike':
    case 'playerHit':
      return 'atakuje'
    case 'stunned':
      return phase.spell ? 'rysuje znak zaklęcia' : 'sięga po zaklęcie'
    case 'ritual':
      return 'rysuje znak zaklęcia'
    case 'spellCast':
    case 'spellHit':
    case 'ritualCast':
      return `rzuca: ${ITEM_NAMES[phase.spell].take}`
    case 'trip':
      return 'potyka się o własną brodę'
    case 'grimoire':
      return 'wertuje księgę klątw'
    case 'incant':
      return phase.hex === 'lock' ? 'rysuje kłódkę utopca' : 'rysuje znak klątwy'
    case 'hex':
      return 'wybiera, kogo dosięgnie klątwa'
    case 'hexCast':
      return `rzuca klątwę: ${HEX_TEXT[phase.hex].name.toLowerCase()}`
    case 'hexStrike':
      return `dosięga klątwą: ${PLAYER_LOOKS[phase.victim].name}`
    case 'curseStrike':
      return 'nakłada udrękę'
    case 'curseBite':
      return 'cierpi udrękę'
    case 'batFlight':
      return 'leci jako nietoperz do uzdrowienia'
    case 'batLand':
      return 'odzyskuje zdrowie'
    case 'foeRolling':
    case 'foeStrike':
      return 'czeka na cios'
    case 'foeHit':
      return phase.face > 0 ? `traci ${phase.face} życia` : 'wychodzi bez szwanku'
    case 'trophy':
      return 'zabiera skarb Zebera'
    case 'aim':
      return 'celuje potworowi w nogę'
    case 'shot':
      return 'strzela potworowi w nogę!'
    case 'finish':
    case 'blow':
      return 'wykańcza potwora'
    case 'gore':
      return 'rozrywa potwora na strzępy!'
    case 'drop':
      return 'wyrzuca coś z plecaka'
    case 'scout':
      return 'zagląda w ciemność i skrzeczy'
    case 'lure':
      return 'wywabia coś z ciemności'
    case 'roost':
      return 'wypatruje ramienia, na którym usiądzie'
    case 'glide':
      return 'leci przez loch'
    case 'horn':
      return 'dmie w róg i przywołuje zeberopodobnego'
    case 'dismount':
      return 'zsiada z zeberopodobnego'
    case 'bury':
      return 'zawala strop za sobą'
    case 'crushed':
      return 'patrzy, jak kamienie lecą na innych'
    case 'dig':
      return 'kopie kilofem w gruzie'
    case 'weld':
      return 'spawa dwie bronie w jedną'
    case 'ignite':
      return 'podpala potwora spawarką'
    case 'burn':
      return 'patrzy, jak potwór płonie'
    case 'perch':
      return `siada na ramieniu: ${PLAYER_LOOKS[phase.host].name} odzyskuje siły`
    case 'foeDead':
      return 'wygrywa walkę'
    case 'retreat':
      return 'ucieka'
    case 'fall':
      return 'pada na ziemię'
    case 'downed':
    case 'rest':
      return 'leży i zbiera siły'
    case 'rise':
      return 'wstaje z ziemi'
    case 'crawl':
      return 'czołga się'
    case 'pickup':
      return `podnosi ${ITEM_NAMES[phase.item].take}`
    case 'swap':
      return 'zamienia broń'
    case 'unlock':
      return 'otwiera skrzynię kluczem'
    case 'chestOpen':
      return 'zdobywa punkt'
    case 'scareWarning':
      return 'słyszy, że coś się skrada'
    case 'scareLeap':
    case 'scareHit':
      return 'walczy ze zjawą'
    case 'scareGone':
      return 'przepędza zjawę'
    case 'gust':
      return 'traci światło: wiatr gasi świecę'
    case 'glow':
      return phase.fighting ? 'oślepia potwora światłem' : 'wzbudza magiczne światło'
    case 'relight':
      return 'zapala świecę'
    case 'heal':
      return 'uzdrawia rany'
    case 'portal':
    case 'portalIn':
    case 'portalOut':
      return 'podróżuje teleportem'
    default:
      return ''
  }
}

/** Kliknięcie w interfejs nie może odebrać grze klawiatury. */
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

interface Props {
  state: GameState
  /** Czy patrzymy oczami własnej postaci, a nie spod sklepienia. */
  inside: boolean
  onSwitch: () => void
}

/** Dolny pasek w cudzej turze: co się dzieje i przełącznik między podglądem a własną postacią. */
export function Spectate({ state, inside, onSwitch }: Props) {
  const { phase } = state
  const look = PLAYER_LOOKS[state.current]
  const monster = isCombat(phase) && !('by' in phase && isScare(phase.by)) ? currentTile(state).monster : null
  return (
    <footer className="hints spectate" data-testid="podglad" data-inside={inside}>
      <p className="hints__message" role="status">
        <span style={{ color: look.hex }}>{look.name}</span>
        {state.possessed !== null && ' (opętany przez krasnala)'} {doing(state)}
        {monster && ` · ${MONSTER_TEXT[monster.kind].short}: ${monster.hp} życia`}
        {phase.name === 'foeHit' && phase.face > 0 && currentPlayer(state).hp === 0 && ' i nie ma już sił'}
      </p>
      <div className="hints__keys">
        <button type="button" tabIndex={-1} className="hint hint--strong hint--button" data-testid="przelacz-widok" onMouseDown={keepFocus} onClick={onSwitch}>
          <kbd>P</kbd> {inside ? 'wróć na podgląd' : 'przejdź na swoją postać'}
        </button>
        {inside && (
          <span className="hint">
            <kbd>A / D</kbd> obrót
          </span>
        )}
        <span className="hint">
          <kbd>M</kbd> mapa
        </span>
      </div>
    </footer>
  )
}
