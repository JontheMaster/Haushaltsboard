import type { ReactNode } from 'react'
import type { FruitId } from './logic'

// Kleine gezeichnete Früchte (48 × 48) in den Tönen des Design Systems, statt Emoji

const Leaf = ({ d }: { d: string }) => <path d={d} fill="var(--pine-600)" />

const ART: Record<FruitId, ReactNode> = {
  banane: (
    <>
      <path d="M8 9c-2 19 12 35 33 31.500 4-.8 5-5 2-7C30 33 21 24 17.500 9 16.500 5 8.500 5 8 9Z" fill="var(--honey-600)" />
      <path d="M12 12c1.500 13 11 24 27 25" fill="none" stroke="var(--peach-600)" strokeWidth="1.800" strokeLinecap="round" opacity=".75" />
      <path d="M8 9.500C8.500 7 8.500 5 9.500 2.500l5 .5c0 2.500 1 4 2.700 5.500-3 1.500-6 2-9.200 1Z" fill="var(--ember-600)" />
      <path d="M41 40.500c3.500-.6 4.800-4.500 2.500-6.700-2 .7-3 4-2.500 6.700Z" fill="var(--ember-600)" />
    </>
  ),
  erdbeere: (
    <>
      <path d="M24 45C13 39 6 29 7.500 20.500 9 13 17 11.500 24 15c7-3.500 15-2 16.500 5.500C42 29 35 39 24 45Z" fill="var(--coral-600)" />
      <path d="M12 21c.6-3 3-4.600 6-4.600" fill="none" stroke="var(--coral-200)" strokeWidth="2.200" strokeLinecap="round" />
      <Leaf d="m24 19-6 4-1.500-5L9 17l6-4.500L13.500 6l7 3L24 3l3.500 6 7-3-1.500 6.500L39 17l-7.500 1-1.500 5Z" />
      {[
        [16, 27],
        [24, 26],
        [32, 27],
        [20, 33],
        [28, 33],
        [24, 39],
      ].map(([x, y]) => (
        <ellipse key={`${x}${y}`} cx={x} cy={y} rx="1.100" ry="1.700" fill="var(--honey-400)" />
      ))}
    </>
  ),
  kiwi: (
    <>
      <circle cx="24" cy="24" r="20.500" fill="var(--ember-400)" />
      <circle cx="24" cy="24" r="18" fill="#7DB35B" />
      <circle cx="24" cy="24" r="12.500" fill="var(--moss-400)" />
      <ellipse cx="24" cy="24" rx="6" ry="5" fill="var(--honey-200)" />
      {Array.from({ length: 12 }, (_, i) => (
        <ellipse key={i} cx="24" cy="14" rx="1.100" ry="2" fill="var(--ember-600)" transform={`rotate(${i * 30} 24 24)`} />
      ))}
    </>
  ),
  mango: (
    <>
      <path d="M31 9c9 3 13 13 9 22-4 8-14 13-23 11C8 40 4 32 8 25c3-5 8-6 12-10s6-8 11-6Z" fill="var(--apricot-600)" />
      <path d="M31 9c9 3 13 13 9 22-2 4-6 7-10 9 6-11 5-21-3-29.500 1-.9 2.500-1.900 4-1.500Z" fill="var(--coral-400)" opacity=".75" />
      <path d="M13 28c1.500-3 4-4.500 7-6.500" fill="none" stroke="var(--honey-200)" strokeWidth="2.400" strokeLinecap="round" />
      <path d="M31 10c0-2 .5-4 2-5.500" fill="none" stroke="var(--ember-600)" strokeWidth="2.200" strokeLinecap="round" />
      <Leaf d="M32 7c-5 1-10-.5-13-4 5-2 11-1 13 4Z" />
    </>
  ),
  ananas: (
    <>
      <Leaf d="M24 18c-7-1-10-5-11-10 3 .5 5 1.500 7 3.500C20 7.500 21.500 4 24 1c2.500 3 4 6.500 4 10.500 2-2 4-3 7-3.500-1 5-4 9-11 10Z" />
      <ellipse cx="24" cy="31" rx="12.500" ry="15" fill="var(--honey-600)" />
      <path
        d="m13.500 23 17 20M12 31l12 15M18 17l18 20M34.500 23l-17 20M36 31 24 46M30 17 12 37"
        stroke="var(--peach-600)"
        strokeWidth="1.500"
        strokeLinecap="round"
        fill="none"
      />
    </>
  ),
  heidelbeere: (
    <>
      <circle cx="31" cy="30" r="13" fill="#5D3A8E" />
      <circle cx="17" cy="23" r="13" fill="#9B7BD4" />
      <path d="M10 18c1.500-3 4-4 6.500-4" fill="none" stroke="#EEE7F9" strokeWidth="2.200" strokeLinecap="round" />
      <path d="m17 20 1.600 2.300 2.800-.2-1.500 2.400 1.400 2.400-2.700-.3L17 29l-1.600-2.400-2.700.3 1.400-2.400-1.500-2.400 2.800.2Z" fill="#46286D" />
      <path d="m33 29 1.400 2 2.500-.2-1.300 2.100 1.200 2.100-2.400-.3-1.400 2-1.400-2-2.400.3 1.200-2.100-1.300-2.100 2.500.2Z" fill="#9B7BD4" />
      <Leaf d="M27 12c2-6 8-9 15-8-1 6-7 10-15 8Z" />
    </>
  ),
  apfel: (
    <>
      <path d="M24 14c5-4 13-3 16 4 3 9-3 25-10 25-2.500 0-3.500-1.500-6-1.500S20.500 43 18 43C11 43 5 27 8 18c3-7 11-8 16-4Z" fill="#7DB35B" />
      <path d="M13 22c.5-2.500 2-4 4.500-4.500" fill="none" stroke="var(--honey-200)" strokeWidth="2.400" strokeLinecap="round" />
      <path d="M24 15c0-4 .5-7 3-10" fill="none" stroke="var(--ember-600)" strokeWidth="2.400" strokeLinecap="round" />
      <Leaf d="M27 9c2-4 7-6 12-5-1 5-6 8-12 5Z" />
    </>
  ),
  orange: (
    <>
      <circle cx="24" cy="24" r="20.500" fill="#D9732E" />
      <circle cx="24" cy="24" r="17.500" fill="var(--honey-200)" />
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          d="M24 22.500 18.800 10.500a14 14 0 0 1 10.400 0Z"
          fill="var(--apricot-600)"
          transform={`rotate(${i * 45} 24 24)`}
          strokeLinejoin="round"
        />
      ))}
    </>
  ),
}

export function Fruit({ id, size, className = '' }: { id: FruitId; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden="true">
      {ART[id]}
    </svg>
  )
}
