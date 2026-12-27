import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Choice } from '../../components/Choice'
import { Icon } from '../../components/Icon'
import { Sheet } from '../../components/Sheet'
import { BigGame, GameWatch, LiveBadge, whenText } from './GameView'
import { gameTitle, isOver, isRunning, type Game } from './logic'
import { bestProvider, PROVIDERS } from './providers'
import { setWatchChoice } from './sportStore'

/** Fenster zu einem Spiel: Stand, Sender, Fernseher; Sender selbst wählen, wenn er noch fehlt oder nicht stimmt */
export function GameSheet({ g, now, onClose }: { g: Game; now: Date; onClose: () => void }) {
  const [edit, setEdit] = useState(false)
  const [failed, setFailed] = useState(false)
  const live = isRunning(g, now)
  const open = g.status !== 'off' && !isOver(g, now)
  const auto = bestProvider({ ...g, watch_choice: null })
  // ProA läuft immer bei Sporteurope.TV, da gibt es nichts zu wählen
  const choosable = open && g.source !== 'proa'
  const showChoice = choosable && (edit || (!bestProvider(g) && g.watch_choice !== 'none' && !g.tv_known))
  // hängt am body: in der Kachel würde „fixed“ wegen der Einblend-Animation ab der Kachel rechnen
  return createPortal(
    <Sheet title={gameTitle(g)} onClose={onClose}>
      <div className="flex items-center gap-2">
        <span className="hb-dart-sub flex-1 flex-wrap">
          {live && <LiveBadge />}
          <span>{[g.comp, g.round, live ? null : whenText(g, now)].filter(Boolean).join(' · ')}</span>
        </span>
        <GameWatch g={g} now={now} />
      </div>
      <BigGame g={g} now={now} full />
      {failed && (
        <p role="status" className="rounded-md bg-urgent-soft px-3 py-2 text-label text-urgent">
          Speichern hat nicht geklappt. Prüf die Verbindung.
        </p>
      )}
      {showChoice ? (
        <Choice<string | null>
          label="Wo läuft das Spiel?"
          options={[
            { value: null, label: auto ? `Automatisch (${auto.name})` : 'Automatisch' },
            ...PROVIDERS.filter((p) => p.id !== 'sporteurope').map((p) => ({ value: p.id, label: p.name })),
            { value: 'none', label: 'Nicht bei uns' },
          ]}
          isSelected={(v) => v === g.watch_choice}
          onSelect={async (v) => {
            setFailed(!(await setWatchChoice(g.id, v)))
            setEdit(true)
          }}
        />
      ) : (
        choosable && (
          <button type="button" className="hb-sp-link self-start" onClick={() => setEdit(true)}>
            Sender ändern
          </button>
        )
      )}
      {g.details.url && (
        <a className="hb-sp-link self-start" href={g.details.url} target="_blank" rel="noreferrer">
          Alle Spieldaten ansehen <Icon icon={ExternalLink} size={15} />
        </a>
      )}
    </Sheet>,
    document.body,
  )
}
