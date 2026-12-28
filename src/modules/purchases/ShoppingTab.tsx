import { useState } from 'react'
import { useMembers } from '../../lib/members'
import { ShoppingTile } from '../shopping/ShoppingTile'
import { useEnabledModules } from '../useModules'
import { PurchaseList } from './PurchaseList'

type Part = 'einkauf' | 'anschaffungen'
const KEY = 'hb-shop-part'

function savedPart(): Part {
  try {
    return localStorage.getItem(KEY) === 'anschaffungen' ? 'anschaffungen' : 'einkauf'
  } catch {
    return 'einkauf'
  }
}

/** Handy, Reiter „Einkauf“: Bring!-Liste und Anschaffungen; ist eins davon ausgeschaltet, ohne Umschalter */
export function ShoppingTab() {
  const enabled = useEnabledModules()
  const [chosen, setChosen] = useState<Part>(savedPart)
  const bring = enabled?.has('einkauf') !== false
  // Das Tablet-Konto darf die Anschaffungen nicht lesen (RLS), also auch keinen Umschalter zeigen
  const { me } = useMembers()
  const purchases = enabled?.has('anschaffungen') === true && !me.is_board
  const part: Part = !purchases ? 'einkauf' : !bring ? 'anschaffungen' : chosen

  const choose = (p: Part) => {
    setChosen(p)
    try {
      localStorage.setItem(KEY, p)
    } catch {
      // nur Komfort
    }
  }

  return (
    <>
      {bring && purchases && (
        <div className="hb-seg hb-seg-fill" role="group" aria-label="Liste">
          {(['einkauf', 'anschaffungen'] as const).map((p) => (
            <button key={p} type="button" className={part === p ? 'is-on' : ''} aria-pressed={part === p} onClick={() => choose(p)}>
              {p === 'einkauf' ? 'Einkauf' : 'Anschaffungen'}
            </button>
          ))}
        </div>
      )}
      {part === 'einkauf' ? <ShoppingTile size="m" delay={0} /> : <PurchaseList />}
    </>
  )
}
