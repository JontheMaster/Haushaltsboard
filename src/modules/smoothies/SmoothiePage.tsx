import { Check, Lightbulb, RotateCcw, ShoppingCart } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { useImageUrl } from '../meals/recipeStore'
import { Fruit } from './Fruit'
import { fruitOf, fruitsOf, isComplete, layerColor, splitLine } from './logic'
import { MixGlass } from './MixGlass'
import type { Smoothie } from './smoothieStore'

/** Bild mit Flüssigkeitskante; ohne Foto die Früchte des Smoothies groß auf seiner Farbe */
export function SmoothieImage({ smoothie, large, hero }: { smoothie: Smoothie; large?: boolean; hero?: boolean }) {
  // die kleine Vorschau ist schon geladen: gleich zeigen, bis das große Bild da ist
  const thumb = useImageUrl(smoothie.thumb_path)
  const full = useImageUrl(large ? smoothie.image_path : null)
  const url = full ?? thumb
  const fruits = fruitsOf(smoothie)
  return (
    <span className={`hb-smoothie-img ${smoothie.image_path ? '' : 'is-drawn'}`} style={hero ? { viewTransitionName: 'smoothie-hero' } : undefined}>
      {url ? (
        <img src={url} alt="" draggable={false} />
      ) : (
        !smoothie.image_path && (
          <span className="hb-smoothie-still">
            {[fruits[1] ?? fruits[0], fruits[0], fruits[2] ?? fruits[0]].map((f, i) => (
              <Fruit key={i} id={f} />
            ))}
          </span>
        )
      )}
      <svg className="hb-smoothie-wave" viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 12q25-12 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0v12H0Z" />
      </svg>
    </span>
  )
}

/** Eine Seite: Bild, Zutaten zum Antippen (füllen das Glas), Einkaufsliste, kurze Anleitung */
export function SmoothiePage({ smoothie: s, current, near, onShop }: { smoothie: Smoothie; current: boolean; near: boolean; onShop: () => void }) {
  // Reihenfolge des Antippens = Schichten im Glas
  const [inside, setInside] = useState<number[]>([])
  const done = new Set(inside)
  const mixed = isComplete(s.ingredients, done)
  const fruits = fruitsOf(s)
  const toggle = (i: number) => {
    const next = done.has(i) ? inside.filter((x) => x !== i) : [...inside, i]
    setInside(next)
    if (!mixed && isComplete(s.ingredients, new Set(next))) navigator.vibrate?.([20, 400, 40, 60, 40, 60, 40])
    else navigator.vibrate?.(12)
  }
  return (
    <article className={`hb-smoothie-page hb-smoothie-${s.color} ${current ? 'is-current' : ''}`} aria-label={s.title} inert={!current}>
      <SmoothieImage smoothie={s} large={near} hero={current} />
      {s.image_path && (
        <span className="hb-smoothie-fruits" aria-hidden="true">
          {fruits.map((f) => (
            <Fruit key={f} id={f} />
          ))}
        </span>
      )}
      <div className="hb-smoothie-body">
        <div className="flex items-end gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h3 className="hb-smoothie-title">{s.title}</h3>
            {s.ingredients.length > 0 && (
              <p role="status" className="text-label text-ink-muted">
                {mixed ? (
                  <span key="fertig" className="hb-smoothie-ready">
                    Fertig, lass es dir schmecken
                  </span>
                ) : (
                  'Tipp an, was schon im Mixer ist'
                )}
              </p>
            )}
          </div>
          {s.ingredients.length > 0 && (
            <MixGlass layers={inside.map((i) => layerColor(s.ingredients[i]))} total={s.ingredients.length} mixed={mixed} fruit={fruits[0]} />
          )}
        </div>
        <div className="hb-smoothie-cols">
          <div className="hb-smoothie-col">
            <ul className="hb-smoothie-ings">
              {s.ingredients.map((line, k) => {
                const { qty, name } = splitLine(line)
                const fruit = fruitOf(name)
                const on = done.has(k)
                return (
                  <li key={k}>
                    <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(k)}>
                      <span className="hb-smoothie-mark">
                        {on ? (
                          <span className="hb-smoothie-check">
                            <Icon icon={Check} size={16} />
                          </span>
                        ) : fruit ? (
                          <Fruit id={fruit} size={26} />
                        ) : (
                          <i style={{ background: layerColor(line) }} />
                        )}
                      </span>
                      <span className="min-w-0">
                        {qty && <b>{qty} </b>}
                        {name}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {s.ingredients.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Button icon={<Icon icon={ShoppingCart} size={20} />} onClick={onShop}>
                  Auf die Einkaufsliste
                </Button>
                {inside.length > 0 && (
                  <button type="button" className="hb-icon-btn" aria-label="Glas leeren" onClick={() => setInside([])}>
                    <Icon icon={RotateCcw} size={20} />
                  </button>
                )}
              </div>
            )}
          </div>
          {(s.steps.length > 0 || s.tip) && (
            <div className="hb-smoothie-col">
              {s.steps.length > 0 && (
                <ol className="hb-smoothie-steps">
                  {s.steps.map((t, k) => (
                    <li key={k}>{t}</li>
                  ))}
                </ol>
              )}
              {s.tip && (
                <p className="hb-smoothie-tip">
                  <Icon icon={Lightbulb} size={18} />
                  <span>{s.tip}</span>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  )
}
