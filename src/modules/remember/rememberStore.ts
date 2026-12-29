import { useEffect, useSyncExternalStore } from 'react'
import type { Tables } from '../../lib/database.types'
import { useMembers } from '../../lib/members'
import { supabase } from '../../lib/supabase'
import { addDays, berlinDay, useNow, useToday } from '../../lib/time'
import { habitDue, isDue, isSnoozed } from './logic'

// „Nicht vergessen“: ein gemeinsamer Stand pro Gerät, live per Realtime (keine Abfragen im Takt).
// fresh_items = was da/offen ist (startet ein NFC-Sticker), habits + habit_log = „Mal wieder“.

export type FreshItem = Tables<'fresh_items'>
export type Habit = Tables<'habits'> & { last: string | null }

type State = { fresh: FreshItem[]; habits: Habit[]; loaded: boolean }
let state: State = { fresh: [], habits: [], loaded: false }
const listeners = new Set<() => void>()
let started = false

function set(next: State) {
  state = next
  listeners.forEach((l) => l())
}

async function load() {
  const [fresh, habits, log] = await Promise.all([
    supabase.from('fresh_items').select('*').is('gone_at', null).order('expires_on').order('label'),
    supabase.from('habits').select('*').order('created_at'),
    // längster Abstand ist 60 Tage; älter heißt ohnehin „wieder dran“
    supabase.from('habit_log').select('habit_id, done_on').gte('done_on', addDays(berlinDay(), -120)).order('done_on', { ascending: false }),
  ])
  if (fresh.error || habits.error || log.error) return
  const last = new Map<string, string>()
  for (const l of log.data) if (!last.has(l.habit_id)) last.set(l.habit_id, l.done_on)
  set({ fresh: fresh.data, habits: habits.data.map((h) => ({ ...h, last: last.get(h.id) ?? null })), loaded: true })
}

function start() {
  if (started) return
  started = true
  load()
  const ch = supabase.channel('nicht-vergessen')
  for (const table of ['fresh_items', 'habits', 'habit_log']) ch.on('postgres_changes', { event: '*', schema: 'public', table }, load)
  ch.subscribe()
  // nach dem Aufwachen (Tablet aus, App im Hintergrund) verpasste Änderungen holen
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && load())
}

export function useRemember(): State {
  useEffect(start, [])
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

/** Was heute dran ist. Am eigenen Handy nur die eigenen und gemeinsamen Gewohnheiten, an der Wand alle */
export function useDueNow(wall: boolean) {
  const { fresh, habits } = useRemember()
  const { me } = useMembers()
  const today = useToday()
  const now = useNow(60_000).getTime()
  // lange gedrückt = einen Tag lang keine Karte
  const shown = fresh.filter((f) => !isSnoozed(f, f.snoozed_at && berlinDay(new Date(f.snoozed_at)), today, now))
  return {
    today,
    /** alles, was da oder offen und nicht ausgeblendet ist */
    all: shown,
    /** davon, was bald weg muss */
    fresh: shown.filter((f) => isDue(f.warn_on, today)),
    habits: habits.filter((h) => habitDue(h.every_days, h.last, today) && (wall || !h.member || h.member === me.id)),
  }
}

/** Aufgegessen oder weggeworfen: verschwindet überall */
export async function markGone(id: string): Promise<boolean> {
  const { error } = await supabase.from('fresh_items').update({ gone_at: new Date().toISOString() }).eq('id', id)
  if (!error) set({ ...state, fresh: state.fresh.filter((f) => f.id !== id) })
  return !error
}

/** Karten „Noch da“ / „Muss weg“ für einen Tag ausblenden (überall) bzw. wieder zeigen; die Tage laufen weiter */
export async function snoozeFresh(ids: string[], on: boolean): Promise<boolean> {
  const snoozed_at = on ? new Date().toISOString() : null
  const { error } = await supabase.from('fresh_items').update({ snoozed_at }).in('id', ids)
  if (!error) set({ ...state, fresh: state.fresh.map((f) => (ids.includes(f.id) ? { ...f, snoozed_at } : f)) })
  return !error
}

/** Gewohnheit für heute gemacht; doppelt am selben Tag zählt einmal */
export async function logHabit(id: string, by: string | null): Promise<boolean> {
  const { error } = await supabase
    .from('habit_log')
    .upsert({ habit_id: id, done_on: berlinDay(), done_by: by }, { onConflict: 'habit_id,done_on', ignoreDuplicates: true })
  if (!error) await load()
  return !error
}

export async function undoHabit(id: string): Promise<boolean> {
  const { error } = await supabase.from('habit_log').delete().eq('habit_id', id).eq('done_on', berlinDay())
  if (!error) await load()
  return !error
}

export async function saveHabit(id: string | null, row: { label: string; icon: string; every_days: number; member: string | null }): Promise<boolean> {
  const { error } = id ? await supabase.from('habits').update(row).eq('id', id) : await supabase.from('habits').insert(row)
  if (!error) await load()
  return !error
}

export async function deleteHabit(id: string): Promise<boolean> {
  const { error } = await supabase.from('habits').delete().eq('id', id)
  if (!error) await load()
  return !error
}
