import { useEffect, useSyncExternalStore } from 'react'
import type { Tables } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import type { Priority } from './logic'

// Anschaffungsliste (Wunsch Jonathan 28.12.2026): ein gemeinsamer Stand pro Gerät, live per Realtime. Nur am Handy (RLS: Tablet sieht nichts).

export type Purchase = Tables<'purchases'>
export type PurchaseInput = { name: string; price: number | null; url: string | null; note: string | null; priority: Priority }

type State = { items: Purchase[]; status: 'loading' | 'ready' | 'error' }
let state: State = { items: [], status: 'loading' }
const listeners = new Set<() => void>()
let started = false

function set(next: State) {
  state = next
  listeners.forEach((l) => l())
}

async function load() {
  const { data, error } = await supabase.from('purchases').select('*').order('created_at', { ascending: false })
  // Bei einem Aussetzer den letzten Stand behalten
  if (error) set({ ...state, status: state.status === 'ready' ? 'ready' : 'error' })
  else set({ items: data, status: 'ready' })
}

function start() {
  if (started) {
    if (state.status === 'error') load()
    return
  }
  started = true
  load()
  supabase.channel('purchases').on('postgres_changes', { event: '*', schema: 'public', table: 'purchases' }, load).subscribe()
}

export function usePurchases(): State {
  useEffect(start, [])
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

const replace = (p: Purchase) => set({ ...state, items: state.items.map((i) => (i.id === p.id ? p : i)) })

export async function addPurchase(input: PurchaseInput, by: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('purchases')
    .insert({ ...input, created_by: by })
    .select()
    .single()
  if (error) return false
  set({ ...state, items: [data, ...state.items.filter((i) => i.id !== data.id)] })
  return true
}

export async function updatePurchase(id: string, input: PurchaseInput): Promise<boolean> {
  const { data, error } = await supabase.from('purchases').update(input).eq('id', id).select().single()
  if (error) return false
  replace(data)
  return true
}

/** Gekauft oder wieder offen: sofort zeigen, bei Fehler zurück */
export async function setBought(item: Purchase, by: string | null): Promise<boolean> {
  const patch = { bought_at: by ? new Date().toISOString() : null, bought_by: by }
  replace({ ...item, ...patch })
  const { error } = await supabase.from('purchases').update(patch).eq('id', item.id)
  if (error) replace(item)
  return !error
}

export async function deletePurchase(id: string): Promise<boolean> {
  const { error } = await supabase.from('purchases').delete().eq('id', id)
  if (!error) set({ ...state, items: state.items.filter((i) => i.id !== id) })
  return !error
}

/** Gelöschtes unverändert zurückholen */
export async function restorePurchase(item: Purchase): Promise<boolean> {
  const { error } = await supabase.from('purchases').insert(item)
  if (!error) await load()
  return !error
}
