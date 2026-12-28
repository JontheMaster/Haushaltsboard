import { useEffect, useSyncExternalStore } from 'react'
import type { Tables } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import { resize } from '../meals/recipeStore'
import type { SmoothieColor } from './logic'

// Smoothies (Wunsch Jonathan 28.12.2026): ein gemeinsamer Stand pro Gerät, live per Realtime. Das Tablet darf nur lesen (RLS).

export type Smoothie = Tables<'smoothies'>
export type SmoothieInput = { title: string; color: SmoothieColor; ingredients: string[]; steps: string[]; tip: string | null }

const BUCKET = 'recipes'

type State = { items: Smoothie[]; status: 'loading' | 'ready' | 'error' }
let state: State = { items: [], status: 'loading' }
const listeners = new Set<() => void>()
let started = false

function set(next: State) {
  state = next
  listeners.forEach((l) => l())
}

async function load() {
  const { data, error } = await supabase.from('smoothies').select('*').order('title')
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
  supabase.channel('smoothies').on('postgres_changes', { event: '*', schema: 'public', table: 'smoothies' }, load).subscribe()
}

export function useSmoothies(): State {
  useEffect(start, [])
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

// Offene Smoothie-Seite an der Wand: Bildschirmschoner und Rückkehr zu „Heute“ warten so lange (das Glas wäre sonst leer)
let mixing = false
const mixListeners = new Set<() => void>()
export function setMixing(on: boolean) {
  if (mixing === on) return
  mixing = on
  mixListeners.forEach((l) => l())
}
export function useMixing(): boolean {
  return useSyncExternalStore(
    (cb) => {
      mixListeners.add(cb)
      return () => mixListeners.delete(cb)
    },
    () => mixing,
  )
}

const paths = (s: Smoothie) => [s.image_path, s.thumb_path].filter((p): p is string => !!p)

/** Bild in zwei Größen in den privaten Speicher legen */
async function upload(id: string, image: Blob) {
  const v = Date.now()
  const image_path = `full/smoothie-${id}-${v}.jpg`
  const thumb_path = `thumb/smoothie-${id}-${v}.jpg`
  const [full, thumb] = await Promise.all([resize(image, 1400, 0.82), resize(image, 480, 0.78)])
  const store = supabase.storage.from(BUCKET)
  for (const [path, blob] of [
    [image_path, full],
    [thumb_path, thumb],
  ] as const) {
    const { error } = await store.upload(path, blob, { contentType: 'image/jpeg' })
    if (error) throw error
  }
  return { image_path, thumb_path }
}

/** Anlegen oder ändern; image: undefined = bleibt, null = entfernen, Blob = neues Bild */
export async function saveSmoothie(input: SmoothieInput, opts: { old?: Smoothie; image?: Blob | null; by: string }): Promise<string | null> {
  const id = opts.old?.id ?? crypto.randomUUID()
  try {
    const img = opts.image ? await upload(id, opts.image) : opts.image === null ? { image_path: null, thumb_path: null } : {}
    const row = { ...input, ...img }
    const { error } = opts.old
      ? await supabase.from('smoothies').update(row).eq('id', id)
      : await supabase.from('smoothies').insert({ ...row, id, created_by: opts.by })
    if (error) throw error
    if (opts.image !== undefined && opts.old && paths(opts.old).length) await supabase.storage.from(BUCKET).remove(paths(opts.old))
    await load()
    return id
  } catch {
    return null
  }
}

export async function deleteSmoothie(s: Smoothie): Promise<boolean> {
  const { error } = await supabase.from('smoothies').delete().eq('id', s.id)
  if (error) return false
  set({ ...state, items: state.items.filter((i) => i.id !== s.id) })
  if (paths(s).length) await supabase.storage.from(BUCKET).remove(paths(s))
  return true
}
