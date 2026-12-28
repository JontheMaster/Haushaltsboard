import { useId } from 'react'
import type { FruitId } from './logic'
import { Fruit } from './Fruit'

const TOP = 34
const BOTTOM = 91

/**
 * Glas neben dem Namen: jede angetippte Zutat fällt als eigene Schicht hinein; ist alles Nötige drin, wird gemixt
 * (wackelt, wirbelt, nimmt die Farbe des Smoothies an) und Trinkhalm und Frucht kommen an den Rand. Ablauf rein per CSS.
 */
export function MixGlass({ layers, total, mixed, fruit }: { layers: string[]; total: number; mixed: boolean; fruit: FruitId }) {
  const clip = useId()
  const h = (BOTTOM - TOP) / Math.max(total, 1)
  return (
    <span className={`hb-mix ${mixed ? 'is-mixed' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 72 100" className="hb-mix-glass">
        <clipPath id={clip}>
          <path d="M13 26h46l-4.800 59a7 7 0 0 1-7 6.400H24.800a7 7 0 0 1-7-6.400Z" />
        </clipPath>
        <path className="hb-mix-straw" d="M38 80 49 8l11-3" />
        <path className="hb-mix-back" d="M11 22h50l-5 63.500a9 9 0 0 1-9 8H25a9 9 0 0 1-9-8Z" />
        <g clipPath={`url(#${clip})`}>
          {layers.map((c, i) => (
            <rect key={i} className="hb-mix-layer" x="8" width="56" y={BOTTOM - h * (i + 1)} height={h + 0.6} style={{ fill: c }} />
          ))}
          <g className="hb-mix-drink">
            <rect x="8" y={TOP} width="56" height="60" />
            <g className="hb-mix-swirl">
              <path d="M-30 48q9-7 18 0t18 0 18 0 18 0 18 0 18 0 18 0 18 0" />
              <path d="M-30 62q9-7 18 0t18 0 18 0 18 0 18 0 18 0 18 0 18 0" />
              <path d="M-30 76q9-7 18 0t18 0 18 0 18 0 18 0 18 0 18 0 18 0" />
            </g>
            <ellipse className="hb-mix-foam" cx="36" cy={TOP} rx="25" ry="4.500" />
          </g>
        </g>
        {/* neuer Tropfen je Zutat: der Schlüssel startet die Animation neu */}
        {layers.length > 0 && <circle key={layers.length} className="hb-mix-drop" cx="36" cy="30" r="5" style={{ fill: layers[layers.length - 1] }} />}
        <path className="hb-mix-rim" d="M11 22h50l-5 63.500a9 9 0 0 1-9 8H25a9 9 0 0 1-9-8Z" />
        <path className="hb-mix-shine" d="m18 34 3 40" />
      </svg>
      <Fruit id={fruit} className="hb-mix-fruit" />
    </span>
  )
}
