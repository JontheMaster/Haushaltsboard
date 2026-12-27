import { Scale, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../../components/Button'
import { Choice } from '../../components/Choice'
import { Icon } from '../../components/Icon'
import { Sheet } from '../../components/Sheet'
import { supabase } from '../../lib/supabase'
import { setModuleConfig, useModuleConfig } from '../useModules'
import { iconOf } from './finStore'
import {
  closestPreset,
  DEFAULT_TARGET,
  euro0,
  GROUPS,
  isTarget,
  PRESETS,
  splitHint,
  splitRest,
  splitRows,
  splitTip,
  suggestedGroup,
  type Group,
  type SplitData,
  type SplitRow,
  type Target,
} from './splitLogic'

type SplitConfig = { target?: Target; groups?: Record<string, Group> }

const monthShort = (m: string) => new Intl.DateTimeFormat('de-DE', { month: 'short', timeZone: 'UTC' }).format(new Date(`${m}T12:00:00Z`)).replace('.', '')
const targetText = (t: Target) => t.join('-')

/** Aufteilung (27.12.2026, Wunsch Jonathan): Nötiges, Schönes, Sparen im Vergleich zu einem Richtwert; nur gemeinsames Geld, nur Handy */
export function SplitCard({ showToast }: { showToast: (m: string) => void }) {
  const { split } = useModuleConfig<{ split?: SplitConfig }>('finanzen', {})
  const [data, setData] = useState<SplitData | null>(null)
  const [edit, setEdit] = useState(false)
  useEffect(() => {
    supabase.rpc('fin_split').then(({ data: d }) => setData((d as SplitData | null) ?? null))
  }, [])
  const target = isTarget(split?.target) ? split.target : DEFAULT_TARGET
  const groups = split?.groups ?? {}
  const rows = data && splitRows(data, groups, target)
  if (!data || !rows) return null

  const n = data.months.length
  const range = n > 1 ? `${monthShort(data.months[0])} bis ${monthShort(data.months[n - 1])}` : monthShort(data.months[0])
  const rest = splitRest(data, rows)
  const tip = splitTip(rows)
  return (
    <section className="hb-tile hb-tile-static gap-3">
      <div className="flex items-center gap-2">
        <h3 className="flex flex-1 items-center gap-2 font-semibold text-ink">
          <Icon icon={Scale} size={18} />
          Aufteilung
        </h3>
        <button type="button" className="hb-icon-btn" aria-label="Aufteilung anpassen" onClick={() => setEdit(true)}>
          <Icon icon={SlidersHorizontal} size={20} />
        </button>
      </div>
      <span className="text-label text-ink-muted">
        Nur euer gemeinsames Geld · Schnitt {range} · {euro0(data.income)} im Monat eingezahlt
      </span>
      {rows.map((r) => (
        <SplitBar key={r.group} row={r} />
      ))}
      <p className="font-semibold text-ink">{splitHint(data, rows)}</p>
      {tip && <p className="text-label text-ink-muted">{tip}</p>}
      <span className="text-label text-ink-muted">
        Strich = Richtwert {targetText(target)}
        {Math.abs(rest) >= 1 && (rest > 0 ? ` · ${euro0(rest)} im Monat blieben auf dem Konto` : ` · ${euro0(-rest)} im Monat mehr raus als eingezahlt`)}
      </span>
      {edit && (
        <SplitSheet
          data={data}
          rows={rows}
          target={target}
          groups={groups}
          onClose={() => setEdit(false)}
          onSave={async (next) => {
            const ok = await setModuleConfig('finanzen', { split: next })
            showToast(ok ? 'Aufteilung gespeichert' : 'Speichern hat nicht geklappt.')
            if (ok) setEdit(false)
          }}
        />
      )}
    </section>
  )
}

function SplitBar({ row }: { row: SplitRow }) {
  const share = Math.round(row.share)
  return (
    <div className={`hb-split is-${row.group}`} role="img" aria-label={`${row.label}: ${share} Prozent, Richtwert ${row.target} Prozent`}>
      <div className="flex items-baseline gap-2">
        <span className="flex-1 font-semibold text-ink">{row.label}</span>
        <span className="text-label text-ink-muted">{euro0(row.amount)}</span>
        <span className="hb-split-pct">{share} %</span>
      </div>
      <div className="hb-split-track">
        <span className="hb-split-fill" style={{ width: `${Math.min(100, Math.max(0, row.share))}%` }} />
        <span className="hb-split-mark" style={{ left: `${row.target}%` }} />
      </div>
    </div>
  )
}

type SheetProps = {
  data: SplitData
  rows: SplitRow[]
  target: Target
  groups: Record<string, Group>
  onClose: () => void
  onSave: (next: Required<SplitConfig>) => void
}

function SplitSheet({ data, rows, target, groups, onClose, onSave }: SheetProps) {
  const isPreset = (t: Target) => PRESETS.some((p) => targetText(p.target) === targetText(t))
  const [own, setOwn] = useState(!isPreset(target))
  const [values, setValues] = useState<string[]>(target.map(String))
  const [map, setMap] = useState<Record<string, Group>>(groups)
  const best = targetText(closestPreset(rows))
  const next = values.map((v) => (v.trim() === '' ? NaN : Number(v))) as Target
  const sum = next.reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0)
  const valid = isTarget(next)
  const cats = [...data.categories].sort((a, b) => b.avg - a.avg)
  const changed = cats.some((c) => map[c.id] && map[c.id] !== suggestedGroup(c.id))

  return (
    <Sheet title="Aufteilung anpassen" onClose={onClose}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Choice<string>
            label="Richtwert (Nötiges, Schönes, Sparen)"
            options={[...PRESETS.map((p) => ({ value: targetText(p.target), label: targetText(p.target) })), { value: 'own', label: 'Eigene Werte' }]}
            isSelected={(v) => (own ? v === 'own' : v === values.join('-'))}
            onSelect={(v) => {
              setOwn(v === 'own')
              if (v !== 'own') setValues(v.split('-'))
            }}
          />
          <span className="text-label text-ink-muted">
            {own ? 'Zusammen müssen es 100 % sein.' : `${PRESETS.find((p) => targetText(p.target) === values.join('-'))?.hint}.`} Am nächsten an eurem Schnitt: {best}.
          </span>
          {own && (
            <div className="flex gap-3">
              {GROUPS.map((g, i) => (
                <label key={g.id} className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-label text-ink-muted">{g.label} %</span>
                  <input
                    className="hb-input"
                    inputMode="numeric"
                    value={values[i]}
                    onChange={(e) => setValues((x) => x.map((v, j) => (j === i ? e.target.value.replace(/\D/g, '').slice(0, 3) : v)))}
                  />
                </label>
              ))}
            </div>
          )}
          {own && !valid && (
            <span role="status" className="text-label text-urgent">
              Gerade sind es {sum} %.
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-label text-ink">Was gehört wohin?</span>
          <span className="text-label text-ink-muted">Vorausgewählt ist ein Vorschlag, die Beträge sind euer Schnitt pro Monat.</span>
          <ul className="flex flex-col">
            {cats.map((c) => {
              const g = map[c.id] ?? suggestedGroup(c.id)
              return (
                <li key={c.id} className="hb-split-cat">
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon icon={iconOf(c.icon)} size={16} />
                    <span className="min-w-0 flex-1 truncate text-ink">{c.name}</span>
                    <span className="text-label text-ink-muted">{euro0(c.avg)}</span>
                  </span>
                  <div className="hb-seg is-small" role="group" aria-label={`${c.name} gehört zu`}>
                    {GROUPS.map((x) => (
                      <button key={x.id} type="button" aria-pressed={g === x.id} className={g === x.id ? 'is-on' : ''} onClick={() => setMap((m) => ({ ...m, [c.id]: x.id }))}>
                        {x.label}
                      </button>
                    ))}
                  </div>
                </li>
              )
            })}
          </ul>
          <span className="text-label text-ink-muted">
            Zu Sparen zählen außerdem Depot-Käufe und Umbuchungen mit „Sparen“ im Zweck, zuletzt {euro0(data.saving)} im Monat.
          </span>
          {changed && (
            <Button variant="ghost" className="self-start" onClick={() => setMap({})}>
              Vorschlag wiederherstellen
            </Button>
          )}
        </div>
        <p className="text-label text-ink-muted">Der Richtwert ist nur eine Faustregel und eigentlich fürs ganze Nettoeinkommen gedacht. Eure Einstellung gilt für euch beide.</p>
        <Button variant="primary" size="lg" disabled={!valid} onClick={() => onSave({ target: next, groups: map })}>
          Speichern
        </Button>
      </div>
    </Sheet>
  )
}
