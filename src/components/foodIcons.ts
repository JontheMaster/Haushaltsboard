import { createLucideIcon, type LucideIcon } from 'lucide-react'

// Eigene Lebensmittel-Symbole im Stil von Lucide (24 × 24, nur Linien), weil es dort z. B. keine Kiwi und kein Brot gibt
// (Wunsch Jonathan 30.12.2026). Verwendung wie jedes andere Icon über <Icon icon={…} />.

type Node = [string, Record<string, string>]
const draw = (name: string, node: Node[]): LucideIcon =>
  createLucideIcon({ name, size: 24, node: node.map(([tag, attrs], i) => [tag, { ...attrs, key: `${name}${i}` }]) })
const path = (d: string): Node => ['path', { d }]
const circle = (cx: number, cy: number, r: number): Node => ['circle', { cx: `${cx}`, cy: `${cy}`, r: `${r}` }]

export const Kiwi = draw('kiwi', [
  circle(12, 12, 10),
  circle(12, 12, 2.5),
  path('M12 6.5v.01M15.9 8.1v.01M17.5 12v.01M15.9 15.9v.01M12 17.5v.01M8.1 15.9v.01M6.5 12v.01M8.1 8.1v.01'),
])
export const Bread = draw('bread', [
  path('M6 5a4 4 0 0 0-2 7.46V17a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-4.54A4 4 0 0 0 12 5Z'),
  path('M12 5h6a4 4 0 0 1 2 7.46V17a2 2 0 0 1-2 2h-6'),
])
export const Baguette = draw('baguette', [
  path('M3.3 20.7c-1.9-1.9-1.5-4.4.5-6.4l10-10c2-2 5-2.9 6.9-1s1 4.9-1 6.9l-10 10c-2 2-4.5 2.4-6.4.5Z'),
  path('m7 11.5 2 4M11 7.5l2 4M15 3.7l2 4'),
])
export const Yogurt = draw('yogurt', [path('M3 7h14a4 4 0 0 0 4-4'), path('m5 7 1.3 12.2A2 2 0 0 0 8.3 21h7.4a2 2 0 0 0 2-1.8L19 7'), path('M5.6 12.5h12.8')])
export const Cheese = draw('cheese', [
  path('M2.5 11.5 14 4.3a2 2 0 0 1 1.3-.3 7.5 7.5 0 0 1 6.2 7.5Z'),
  path('M2.5 11.5V18a2 2 0 0 0 2 2h15a2 2 0 0 0 2-2v-6.5'),
  circle(8, 16, 1.5),
  path('M14 11.5a2 2 0 0 0 4 0M15.5 16.5v.01'),
])
export const Jar = draw('jar', [
  ['rect', { x: '6', y: '2', width: '12', height: '4', rx: '1' }],
  path('M7.5 6c0 1.5-2.5 2-2.5 4.5V19a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-8.5C19 8 16.5 7.5 16.5 6'),
  path('M5 12h14M5 17.5h14'),
])
export const Tomato = draw('tomato', [
  path('M12 7.5C9.5 6 3 6 3 13c0 5 4 8.5 9 8.5s9-3.5 9-8.5c0-7-6.5-7-9-5.5Z'),
  path('M12 7.5V2.5M12 7.5 8 5M12 7.5 16 5M12 7.5l-2 3.5M12 7.5l2 3.5'),
])
export const Avocado = draw('avocado', [
  path('M12 2c-2.8 0-4 2.3-4.8 5C6.5 9.5 4.5 11 4.5 14.5a7.5 7.5 0 0 0 15 0c0-3.5-2-5-2.7-7.5C16 4.3 14.8 2 12 2Z'),
  circle(12, 14.5, 3),
])
export const Pear = draw('pear', [
  path('M12 6c-2.2 0-3.2 1.7-3.7 3.6-.5 1.9-2.8 2.9-2.8 6.4a6.5 6 0 0 0 13 0c0-3.5-2.3-4.5-2.8-6.4C15.2 7.7 14.2 6 12 6Z'),
  path('M12 6c0-1.7.6-3 2-4'),
])
export const Strawberry = draw('strawberry', [
  path('M12 22c-4.5-2.5-8-7.5-8-11.5C4 8 6 6.5 8 6.5c1.5 0 3 .5 4 1 1-.5 2.5-1 4-1 2 0 4 1.5 4 4 0 4-3.5 9-8 11.5Z'),
  path('M7.5 3 12 7.5 16.5 3M12 7.5V2'),
  path('M8.5 12v.01M12 14v.01M15.5 12v.01M12 18v.01'),
])
export const BellPepper = draw('bell-pepper', [
  path('M12 7.5C10.5 6 5 6 5 11.5 5 15.5 6.5 22 9.5 22c1.2 0 1.5-1 2.5-1s1.3 1 2.5 1c3 0 4.5-6.5 4.5-10.5C19 6 13.5 6 12 7.5Z'),
  path('M12 7.5C12 5 12.5 3.5 14.5 2.5M12 7.5V12'),
])
export const Cucumber = draw('cucumber', [
  ['rect', { x: '1.5', y: '8', width: '21', height: '8', rx: '4', transform: 'rotate(-45 12 12)' }],
  path('M8 13.5v.01M11 15v.01M11.5 10.5v.01M14.5 11.5v.01M15 7.5v.01M17.5 9v.01'),
])
export const Mushroom = draw('mushroom', [
  path('M3 12a9 9 0 0 1 18 0 1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 12Z'),
  path('M9 13.5V18a3 3 0 0 0 6 0v-4.5'),
  path('M9 8.5v.01M13.5 7v.01M16 10v.01'),
])
export const Potato = draw('potato', [
  path('M3 17.5C1 13.5 3.5 10 8 8.5S13.5 4 18 4.5s4.5 6 2.5 9.5-6 3.5-9 5-6.5 2-8.5-1.5Z'),
  path('M7.5 13v.01M12.5 14.5v.01M12.5 9.5v.01M17 8v.01M17.5 12v.01M7 17v.01'),
])
