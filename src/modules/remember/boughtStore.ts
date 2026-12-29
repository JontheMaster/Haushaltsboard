import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { Tables } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import { addDays, berlinDay, useToday } from '../../lib/time'
import { foodIcon } from './foodIcon'
import { useRemember, type FreshItem } from './rememberStore'

// „Eingekauft“: was in Bring! abgehakt wurde und noch nicht abgeglichen ist (schreibt die Edge Function `bring`), live per Realtime

export type Bought = Tables<'bought_items'>
export type BoughtRow = Bought & { fresh: FreshItem | null }

let state: Bought[] = []
const listeners = new Set<() => void>()
let started = false

function set(next: Bought[]) {
  state = next
  listeners.forEach((l) => l())
}

async function load() {
  const { data, error } = await supabase
    .from('bought_items')
    .select('*')
    .is('seen_at', null)
    .gte('bought_at', `${addDays(berlinDay(), -2)}T00:00:00Z`)
    .order('bought_at')
  if (!error) set(data)
}

function start() {
  if (started) return
  started = true
  load()
  supabase.channel('eingekauft').on('postgres_changes', { event: '*', schema: 'public', table: 'bought_items' }, load).subscribe()
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && load())
}

/** Letzter Einkauf bis „Passt so“, höchstens bis zum Ende des nächsten Tages; dazu die laufende Haltbarkeit */
export function useBought(): BoughtRow[] {
  useEffect(start, [])
  const items = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
  const { fresh } = useRemember()
  const today = useToday()
  return useMemo(() => {
    const byId = new Map(fresh.map((f) => [f.id, f]))
    return items
      .filter((i) => berlinDay(new Date(i.bought_at)) >= addDays(today, -1))
      .map((i) => ({ ...i, fresh: (i.fresh_id && byId.get(i.fresh_id)) || null }))
  }, [items, fresh, today])
}

/** Abgeglichen: die Karte verschwindet überall, die Tage laufen weiter */
export async function markSeen(ids: string[]): Promise<boolean> {
  const { error } = await supabase.from('bought_items').update({ seen_at: new Date().toISOString() }).in('id', ids)
  if (!error) set(state.filter((i) => !ids.includes(i.id)))
  return !error
}

// nacheinander schicken, damit bei schnellem Tippen auf + der letzte Wert gewinnt
let queue: Promise<unknown> = Promise.resolve()

/** Tage ändern oder starten; null = keine Tage */
export function setBoughtDays(id: string, name: string, days: number | null, warn = 1): Promise<boolean> {
  const run = queue.then(async () => {
    const { error } = await supabase.rpc('bought_set_days', { p_id: id, p_days: days, p_warn: warn, p_icon: foodIcon(name) ?? 'Utensils' })
    return !error
  })
  queue = run.catch(() => false)
  return run
}
