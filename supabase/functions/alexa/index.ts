// Alexa-Skill „Haushaltsboard“: Todos per Sprache anlegen, Einkauf auf die Bring!-Liste setzen, vorlesen, was heute ansteht.
// Alexa ruft diese Function direkt auf (ohne Supabase-Login, daher verify_jwt aus).
// Schutz: nur Anfragen mit unserer Skill-ID (Secret ALEXA_SKILL_ID) und frischem Zeitstempel.
import { addDays, berlinDay, eventsOnDay, loadEvents, mondayOf } from '../_shared/calendar.ts'
import { addItems, parseItems } from '../_shared/bring.ts'
import { adminClient } from '../_shared/http.ts'
import { berlinHHMM, startTimer, type TimerAction } from '../_shared/timers.ts'
import { playOnTv } from '../_shared/movieOffers.ts'
import { PLAY_ERRORS, playPlaylist } from '../_shared/spotify.ts'
import { musicConfig, speakerFor } from '../_shared/spotifyConfig.ts'

const db = adminClient()
const TZ = 'Europe/Berlin'
/** Alexa verlangt, dass ältere Anfragen abgelehnt werden (Schutz gegen Wiederholung) */
const MAX_AGE_MS = 150 * 1000
/** So viele Todos liest Alexa höchstens vor, danach „und 3 weitere“ */
const READ_MAX = 6

type Slot = {
  value?: string
  resolutions?: { resolutionsPerAuthority?: { status?: { code?: string }; values?: { value: { name: string } }[] }[] }
}

type AlexaRequest = {
  session?: { application?: { applicationId?: string } }
  context?: { System?: { application?: { applicationId?: string } } }
  request: {
    type: string
    timestamp: string
    intent?: { name: string; slots?: Record<string, Slot> }
  }
}

// ───────── Antworten ─────────

function speak(text: string, { reprompt, end = true }: { reprompt?: string; end?: boolean } = {}): Response {
  return Response.json({
    version: '1.0',
    response: {
      outputSpeech: { type: 'PlainText', text },
      ...(reprompt ? { reprompt: { outputSpeech: { type: 'PlainText', text: reprompt } } } : {}),
      shouldEndSession: end,
    },
  })
}

// ───────── Tag aus dem Satz ─────────

const WEEKDAYS = ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag']
const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember']

type When = { due_date: string | null; this_week: boolean }
const NO_DAY: When = { due_date: null, this_week: false }

/** Wochentag 0 = Montag */
function weekdayOf(day: string): number {
  const [y, m, d] = day.split('-').map(Number)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
}

/** Tag-Angabe → Datum. Wochentage meinen den nächsten (heute gesagt „am Dienstag“ = nächste Woche). */
function resolveDay(phrase: string, today: string): When | null {
  if (phrase === 'heute') return { due_date: today, this_week: false }
  if (phrase === 'morgen') return { due_date: addDays(today, 1), this_week: false }
  if (phrase === 'übermorgen') return { due_date: addDays(today, 2), this_week: false }
  if (/woche$/.test(phrase)) return { due_date: null, this_week: true }
  const wd = WEEKDAYS.indexOf(phrase)
  if (wd >= 0) return { due_date: addDays(today, ((wd - weekdayOf(today) + 6) % 7) + 1), this_week: false }
  // „12. oktober“ oder „12.10.“
  let m = phrase.match(/^(\d{1,2})\.? ?([a-zä]+)$/)
  let day: number | undefined, month: number | undefined
  if (m && MONTHS.includes(m[2])) [day, month] = [Number(m[1]), MONTHS.indexOf(m[2]) + 1]
  m = phrase.match(/^(\d{1,2})\.(\d{1,2})\.?$/)
  if (m) [day, month] = [Number(m[1]), Number(m[2])]
  if (!day || !month || month > 12 || day > 31) return null
  let year = Number(today.slice(0, 4))
  const iso = (y: number) => `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  if (iso(year) < today) year++
  return { due_date: iso(year), this_week: false }
}

const DAY_WORDS = [
  'heute',
  'übermorgen',
  'morgen',
  ...WEEKDAYS,
  '(?:diese|dieser|der|die) woche',
  `\\d{1,2}\\.? ?(?:${MONTHS.join('|')})`,
  '\\d{1,2}\\.\\d{1,2}\\.?',
].join('|')
// Tag am Ende („müll rausbringen für morgen“) oder am Anfang („morgen müll rausbringen“)
const AT_END = new RegExp(`\\s+(?:für |am |bis |in |irgendwann )?(?:nächsten |kommenden |diesen )?(${DAY_WORDS})$`)
const AT_START = new RegExp(`^(?:für |am |bis |in |irgendwann )?(?:nächsten |kommenden |diesen )?(${DAY_WORDS})\\s+`)

/** Trennt eine Tag-Angabe vom Titel; ohne Angabe: noch ohne Tag */
function splitDay(raw: string, today: string): { title: string; when: When } {
  const text = raw.trim().toLowerCase().replace(/\s+/g, ' ')
  for (const re of [AT_END, AT_START]) {
    const m = text.match(re)
    if (!m) continue
    const when = resolveDay(m[1].replace(/^(diese|dieser|der|die) /, 'diese '), today)
    const rest = text.replace(re, '').trim()
    if (when && rest) return { title: rest, when }
  }
  return { title: text, when: NO_DAY }
}

/** Wert des Slots `tag` (AMAZON.DATE), falls Alexa ihn doch füllt: „2026-10-07“, „2026-W41“, „PRESENT_REF“ */
function fromDateSlot(value: string | undefined, today: string): When | null {
  if (!value) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return { due_date: value < today ? today : value, this_week: false }
  if (value === 'PRESENT_REF') return { due_date: today, this_week: false }
  if (/^\d{4}-W\d{2}/.test(value)) return { due_date: null, this_week: true }
  return null
}

function whenText(when: When, today: string): string {
  if (when.this_week) return 'für diese Woche'
  if (!when.due_date) return 'noch ohne Tag'
  if (when.due_date === today) return 'für heute'
  if (when.due_date === addDays(today, 1)) return 'für morgen'
  if (when.due_date === addDays(today, 2)) return 'für übermorgen'
  const name = WEEKDAYS[weekdayOf(when.due_date)]
  const label = name[0].toUpperCase() + name.slice(1)
  if (when.due_date < addDays(today, 7)) return `für ${label}`
  const [, m, d] = when.due_date.split('-').map(Number)
  return `für ${label}, den ${d}. ${MONTHS[m - 1][0].toUpperCase() + MONTHS[m - 1].slice(1)}`
}

// ───────── Füllwörter ─────────

// Je nach Satz („wir müssen noch …“, „dass wir … müssen“) landen Reste im freien Text. Vorn und hinten abschneiden.
const TODO_HEAD = /^(?:(?:dass|daß|bitte|noch|mal|unbedingt|auch|wir|ich|jemand|einer|müssen|muss|sollten|sollte)\s+)+/
const TODO_TAIL = /(?:\s+(?:müssen|muss|sollten|sollte|eintragen|aufschreiben|notieren|hinzufügen|vormerken|nicht vergessen|bitte))+$/
const ITEM_HEAD = /^(?:(?:bitte|noch|mal|wieder|unbedingt|auch|wir|ich|brauchen|brauche)\s+)+/
const ITEM_TAIL = /\s+(?:(?:(?:ist|sind)\s+)?(?:alle|leer|aus|fast leer)|einkaufen|kaufen|besorgen|bitte)$/

function cleanTodo(text: string): string {
  return text.replace(TODO_HEAD, '').replace(TODO_TAIL, '').trim()
}

function cleanItem(text: string): string {
  return text.replace(ITEM_HEAD, '').replace(ITEM_TAIL, '').trim()
}

// ───────── Intents ─────────

// „… auf die Einkaufsliste“ am Ende: das ist Einkauf, kein Todo (falls Alexa den falschen Intent wählt)
const SHOPPING = /\s+(auf|zur|in die|zu der)\s+(die\s+)?(einkaufsliste|einkaufs liste|bring( liste)?|liste)$/i

/** Artikel auf die Bring!-Liste „Zuhause“ */
async function addShopping(raw: string | undefined): Promise<Response> {
  const text = cleanItem(raw?.trim().toLowerCase().replace(SHOPPING, '') ?? '')
  if (!text) return speak('Was soll auf die Einkaufsliste?', { end: false, reprompt: 'Sag zum Beispiel: setz Milch auf die Einkaufsliste.' })
  const items = parseItems(text)
  try {
    await addItems(items)
  } catch (e) {
    console.error(e)
    return speak('Bring ist gerade nicht erreichbar. Versuch es bitte gleich noch einmal.')
  }
  const names = items.map((i) => i.name)
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}` : names[0]
  return speak(`Okay, ${list} ${names.length > 1 ? 'stehen' : 'steht'} auf der Einkaufsliste.`)
}

async function addTodo(slots: Record<string, { value?: string }> | undefined): Promise<Response> {
  const raw = cleanTodo(slots?.titel?.value?.trim().toLowerCase() ?? '')
  if (raw && SHOPPING.test(raw)) return addShopping(raw)
  if (!raw) return speak('Was soll ich eintragen? Sag zum Beispiel: trag Müll rausbringen für morgen ein.', { end: false, reprompt: 'Was soll ich eintragen?' })

  const today = berlinDay(new Date())
  const split = splitDay(raw, today)
  const when = fromDateSlot(slots?.tag?.value, today) ?? split.when
  // nach dem Abtrennen des Tages können wieder Füllwörter vorn stehen („morgen noch …“)
  const clean = cleanTodo(split.title) || split.title
  // Alexa liefert alles klein: wenigstens der Anfang groß
  const title = clean[0].toUpperCase() + clean.slice(1)

  // Per Sprache angelegte Todos sind immer „Offen“ (Alexa weiß nicht, wer spricht)
  const { error } = await db.from('todos').insert({ title, assignee: null, ...when })
  if (error) {
    console.error(error)
    return speak('Das hat leider nicht geklappt. Versuch es bitte gleich noch einmal.')
  }
  return speak(`Okay, ${title} steht ${whenText(when, today)} auf dem Board.`)
}

function timeText(iso: string): string {
  const [h, m] = new Intl.DateTimeFormat('de-DE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).split(':')
  return m === '00' ? `${Number(h)} Uhr` : `${Number(h)} Uhr ${Number(m)}`
}

function listText(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} und ${items[items.length - 1]}`
}

async function whatsUp(): Promise<Response> {
  const today = berlinDay(new Date())
  const monday = mondayOf(today)
  const [{ data: todos }, { data: chores }, { data: members }, calendar] = await Promise.all([
    db.from('todos').select('title, due_date, this_week, assignee').is('done_at', null),
    db.from('chore_tasks').select('rule_id, due_date, week_start, assignee, occurs_on, chore_rules(title)').is('done_at', null).order('occurs_on'),
    db.from('members').select('id, name, is_board'),
    // Alexa spricht laut im Raum: Kalender, die im Besuchsmodus verschwinden, liest sie nie vor
    loadEvents({ hideAlways: true }).catch(() => null),
  ])
  const nameOf = new Map((members ?? []).filter((m) => !m.is_board).map((m) => [m.id, m.name]))

  // Heute fällig (auch Liegengebliebenes); Putzplan je Regel nur die älteste offene Aufgabe
  type Item = { title: string; assignee: string | null }
  const dueToday: Item[] = (todos ?? []).filter((t) => t.due_date && t.due_date <= today)
  const seen = new Set<string>()
  for (const c of chores ?? []) {
    if (c.due_date ? c.due_date > today : c.week_start > monday) continue
    if (!c.due_date) continue // „irgendwann in der Woche“ zählt zu „diese Woche“
    if (seen.has(c.rule_id)) continue
    seen.add(c.rule_id)
    const rule = c.chore_rules as unknown as { title: string } | null
    dueToday.push({ title: rule?.title ?? 'Putzplan', assignee: c.assignee })
  }
  const weekCount = (todos ?? []).filter((t) => !t.due_date && t.this_week).length + (chores ?? []).filter((c) => !c.due_date && c.week_start <= monday).length

  const parts: string[] = []

  // freie Tage aus dem Schichtkalender sind keine Termine; Schichten mit Namen der Art und Person
  const events = calendar ? eventsOnDay(calendar.events, today).filter((e) => !e.shift?.free) : []
  if (events.length) {
    const name = (e: (typeof events)[number]) => (e.shift ? `${e.who ? `${e.who} ` : ''}${e.shift.label ?? e.title}` : e.title)
    const said = events.map((e) => (e.allDay ? name(e) : `um ${timeText(e.start)} ${name(e)}`))
    parts.push(`Termine heute: ${listText(said)}.`)
  } else if (calendar) {
    parts.push('Heute stehen keine Termine im Kalender.')
  }

  if (dueToday.length) {
    const shown = dueToday.slice(0, READ_MAX)
    const groups = new Map<string, string[]>()
    for (const t of shown) {
      const who = t.assignee ? (nameOf.get(t.assignee) ?? 'Offen') : 'Offen'
      groups.set(who, [...(groups.get(who) ?? []), t.title])
    }
    const said = [...groups].map(([who, titles]) => `${who === 'Offen' ? 'offen' : `für ${who}`}: ${listText(titles)}`)
    const rest = dueToday.length - shown.length
    parts.push(`Zu tun heute, ${said.join('; ')}${rest > 0 ? `, und ${rest} weitere` : ''}.`)
  } else {
    parts.push('Für heute ist kein Todo mehr offen.')
  }
  if (weekCount) parts.push(`Diese Woche ${weekCount === 1 ? 'ist noch ein Todo' : `sind noch ${weekCount} Todos`} offen.`)

  return speak(parts.join(' '))
}

// ───────── Timer (z. B. Waschmaschine) ─────────

const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** Wert eines Slots: aufgelöster Name aus dem Sprachmodell (Synonyme), sonst das Gesagte */
function slotText(slot: Slot | undefined): string {
  const hit = slot?.resolutions?.resolutionsPerAuthority?.find((r) => r.status?.code === 'ER_SUCCESS_MATCH')
  return (hit?.values?.[0]?.value.name ?? slot?.value ?? '').trim()
}

/**
 * „Starte die Trocknerwäsche“: startet den Timer einer NFC-Aktion vom Typ „timer“ (dieselben wie am Sticker).
 * Ohne Angabe und mit mehreren Timern fragt Alexa nach; gefunden wird über den Namen des Tags oder der Karte.
 */
async function startTimerBySpeech(slots: Record<string, Slot> | undefined): Promise<Response> {
  const { data } = await db.from('nfc_actions').select('id, label, icon, params').eq('type', 'timer').eq('enabled', true).eq('private', false)
  const timers = (data ?? []) as TimerAction[]
  if (!timers.length) return speak('Es gibt noch keinen Timer. Leg in der App unter NFC-Tags einen an, zum Beispiel für die Waschmaschine.')
  const said = slugify(slotText(slots?.art))
  const nameOf = (t: TimerAction) => [slugify(t.label), slugify(String(t.params?.title ?? ''))]
  // genau getroffen (Name des Tags), sonst ähnlich; passen mehrere (z. B. „Waschmaschine“ bei zwei Wäsche-Timern), nachfragen
  const exact = timers.filter((t) => said && slugify(t.label) === said)
  const close = said ? timers.filter((t) => nameOf(t).some((n) => n && (n === said || n.includes(said) || said.includes(n)))) : timers
  const pick = exact.length === 1 ? exact : close
  const hit = pick.length === 1 ? pick[0] : undefined
  if (!hit) {
    const names = timers.map((t) => t.label)
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} oder ${names.at(-1)}` : names[0]
    return speak(`Welcher Timer? ${list}?`, { end: false, reprompt: `Sag zum Beispiel: ${names[0]}.` })
  }
  const t = await startTimer(hit, null)
  if (!t.ends) return speak('Den Timer konnte ich nicht starten. Prüf in der App die Dauer.')
  return speak(`Okay, ${hit.label} läuft. Fertig um ${berlinHHMM(t.ends)} Uhr, dann meldet sich das Board.`)
}

// ───────── Ast (Tapo-Steckdose im Wohnzimmer) ─────────

/**
 * „Der Ast ist an/aus“: kommt aus einer Alexa-Routine, die zugleich die Tapo-Steckdose schaltet (Tapo selbst kann das
 * Board nicht fragen, Entscheidung Jonathan 21.10.2026). Merkt sich den Zustand in modules „ast“, Wand und Handy zeichnen dann den Ast.
 */
async function setAst(slots: Record<string, Slot> | undefined): Promise<Response> {
  const said = slotText(slots?.zustand).toLowerCase()
  const on = /^(an|ein)/.test(said) ? true : /^(aus|ab)/.test(said) ? false : null
  if (on === null) return speak('Ist der Ast an oder aus?', { end: false, reprompt: 'Sag: der Ast ist an, oder: der Ast ist aus.' })
  const { data } = await db.from('modules').select('config').eq('id', 'ast').maybeSingle()
  const config = { ...((data?.config as Record<string, unknown>) ?? {}), on, at: new Date().toISOString() }
  await db.from('modules').upsert({ id: 'ast', config })
  return speak('Okay.')
}

// ───────── Massagen (Wetten, Wunsch Jonathan 4.11.2026) ─────────

const massageWord = (n: number) => (n === 1 ? 'eine Massage' : `${n} Massagen`)

async function massagePeople(): Promise<{ id: string; name: string }[]> {
  const { data } = await db.from('members').select('id, name, is_board').eq('is_board', false)
  return (data ?? []).map((m) => ({ id: m.id, name: m.name }))
}

async function massageBalance(member: string): Promise<number> {
  const { data } = await db.from('massage_log').select('delta').eq('member', member)
  return Math.max(
    0,
    (data ?? []).reduce((sum, r) => sum + r.delta, 0),
  )
}

/** „Leviona hat eine Massage gewonnen“ (+1) bzw. „… eingelöst“ (-1); ohne Namen fragt Alexa nach */
async function bookMassage(slots: Record<string, Slot> | undefined, delta: 1 | -1): Promise<Response> {
  const people = await massagePeople()
  const said = slotText(slots?.person).toLowerCase()
  const who = people.find((p) => p.name.toLowerCase() === said) ?? people.find((p) => said && p.name.toLowerCase().startsWith(said.slice(0, 3)))
  if (!who) {
    const ask = delta > 0 ? 'Wer hat gewonnen' : 'Wer löst eine Massage ein'
    const names = people.map((p) => p.name).join(' oder ')
    return speak(`${ask}, ${names}?`, { end: false, reprompt: `Sag zum Beispiel: ${people[0]?.name ?? 'Jonathan'} hat eine Massage gewonnen.` })
  }
  const before = await massageBalance(who.id)
  if (delta < 0 && before === 0) return speak(`${who.name} hat gerade keine Massage gut.`)
  const { error } = await db.from('massage_log').insert({ member: who.id, delta, source: 'alexa' })
  if (error) return speak('Das hat nicht geklappt. Versuch es bitte gleich noch einmal.')
  const now = before + delta
  return delta > 0
    ? speak(`Glückwunsch, ${who.name}! Jetzt ${now === 1 ? 'eine Massage' : `${now} Massagen`} gut.`)
    : speak(`Okay, eingelöst. ${who.name} hat ${now === 0 ? 'jetzt keine mehr' : `noch ${massageWord(now)}`} gut.`)
}

/** „Wie viele Massagen hat Leviona gut?“ bzw. ohne Namen für beide */
async function massageStatus(slots: Record<string, Slot> | undefined): Promise<Response> {
  const people = await massagePeople()
  const said = slotText(slots?.person).toLowerCase()
  const asked = people.filter((p) => !said || p.name.toLowerCase() === said)
  const parts = await Promise.all(
    (asked.length ? asked : people).map(async (p) => {
      const n = await massageBalance(p.id)
      return `${p.name} hat ${n === 0 ? 'keine Massage' : massageWord(n)} gut`
    }),
  )
  return speak(`${parts.join(', ')}.`)
}

// ───────── Fernseher (PlayStation-Modus, 14.12.2026) ─────────

/** Befehl für den Fernseh-Launcher ablegen (holt ihn per Long-Polling über die Function `tv`); antwortet sofort */
async function tvCommand(type: 'playstation' | 'power_on'): Promise<Response> {
  const { data: mod } = await db.from('modules').select('enabled').eq('id', 'fernseher').maybeSingle()
  if (mod && !mod.enabled) return speak('Die Fernseher-Steuerung ist im Board ausgeschaltet.')
  const { error } = await db.rpc('tv_request', { p_type: type, p_source: 'alexa' })
  if (error) {
    console.error(error)
    return speak('Den Fernseher konnte ich gerade nicht erreichen.')
  }
  return speak(type === 'playstation' ? 'Okay, PlayStation kommt. Viel Spaß!' : 'Okay, der Fernseher geht an.')
}

/**
 * „Zeit für Dart“ (19.12.2026, Wunsch Jonathan): wie der Knopf „Jetzt schauen“ in der Dart-Kachel, Befehl watch_live
 * (Fernseher an, Joyn mit dem Sport1-Livestream). Titel = heutiger Spieltag, falls einer im Spielplan steht.
 */
async function watchDarts(): Promise<Response> {
  const { data: mod } = await db.from('modules').select('enabled').eq('id', 'fernseher').maybeSingle()
  if (mod && !mod.enabled) return speak('Die Fernseher-Steuerung ist im Board ausgeschaltet.')
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date())
  const { data: day } = await db.from('darts_days').select('title').eq('day', today).limit(1).maybeSingle()
  const raw = (day?.title as string | undefined) ?? ''
  const dayNo = raw.match(/\bday\s+(\d+)/i)?.[1]
  const title = /world darts championship/i.test(raw) ? `WM${dayNo ? ` · Tag ${dayNo}` : ''}` : raw || 'Dart'
  const { error } = await db.rpc('tv_request', {
    p_type: 'watch_live',
    p_source: 'alexa',
    p_payload: { provider: 'joyn', channel: 'sport1', title },
  })
  if (error) {
    console.error(error)
    return speak('Den Fernseher konnte ich gerade nicht erreichen.')
  }
  return speak('Okay, Dart kommt. Sport1 startet gleich, das dauert bis zu einer Minute.')
}

/**
 * „Zeit für unsere Serie“ / „spiel die nächste Folge unserer Serie ab“ (20.12.2026, Wunsch Jonathan): öffnet die Serie,
 * die im Board unter Filme → Serien als „Schauen wir gerade“ markiert ist, in der App des Dienstes (Befehl watch_title).
 */
async function watchSeries(): Promise<Response> {
  const { data: mod } = await db.from('modules').select('enabled').eq('id', 'filme').maybeSingle()
  if (mod && !mod.enabled) return speak('Filme ist im Board ausgeschaltet.')
  const { data: m } = await db.from('movies').select('id').not('watching_since', 'is', null).maybeSingle()
  if (!m) return speak('Ihr habt noch keine Serie ausgewählt. Das geht im Board unter Filme, Serien.')
  const r = await playOnTv(db, m.id, 'alexa')
  if (!r.ok) return speak(r.message)
  // Netflix und Prime öffnen nur die Titelseite, der Launcher drückt dort nichts (Bericht Launcher 20.12.2026)
  const press = /netflix|prime|amazon/i.test(r.service ?? '') ? ' Dann einmal OK drücken, meist steht Fortsetzen schon da.' : ''
  return speak(`Okay, ${r.title} kommt. ${r.service} startet gleich auf dem Fernseher.${press}`)
}

// ───────── Musik (27.12.2026) ─────────

/**
 * „Spiel unsere Playlist (im Wohnzimmer / überall)“: startet die Playlist mit dem Herz aus der Kachel „Musik“ über Spotify
 * auf dem Standard-Lautsprecher bzw. dem genannten. Alexa selbst spielt dabei nichts ab, das macht Spotify Connect.
 */
async function playOurs(slots: Record<string, Slot> | undefined): Promise<Response> {
  const { data: mod } = await db.from('modules').select('enabled, config').eq('id', 'spotify').maybeSingle()
  if (mod && !mod.enabled) return speak('Musik ist im Board ausgeschaltet.')
  const config = musicConfig(mod?.config)
  const list = config.playlists.find((p) => p.uri === config.ours)
  if (!list) return speak('Ihr habt noch keine Playlist als eure markiert. Tippt im Board in der Kachel Musik auf das Herz.')
  const said = slotText(slots?.ort)
  const speaker = speakerFor(config.speakers, said)
  if (!speaker) return speak(said ? `Den Lautsprecher ${said} habt ihr im Board nicht ausgewählt.` : 'Wählt im Board zuerst einen Lautsprecher aus.')
  const r = await playPlaylist(db, list, speaker, config.shuffle)
  if (!r.ok) return speak(PLAY_ERRORS[r.reason])
  return speak('Okay, eure Playlist kommt.')
}

// ───────── Handler ─────────

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Methode nicht erlaubt', { status: 405 })

  let body: AlexaRequest
  try {
    body = await req.json()
  } catch {
    return new Response('Ungültige Anfrage', { status: 400 })
  }

  const skillId = Deno.env.get('ALEXA_SKILL_ID')?.trim()
  const appId = body.session?.application?.applicationId ?? body.context?.System?.application?.applicationId
  if (!skillId || appId !== skillId) {
    console.error('Fremde oder fehlende Skill-ID', { configured: !!skillId })
    return new Response('Nicht erlaubt', { status: 403 })
  }
  if (Math.abs(Date.now() - Date.parse(body.request?.timestamp)) > MAX_AGE_MS) {
    return new Response('Anfrage zu alt', { status: 400 })
  }

  const r = body.request
  // Protokoll zur Fehlersuche (nur Art und erkannte Absicht, keine Inhalte außer dem Ast-Zustand), 24.10.2026
  console.log('alexa', r.type, r.intent?.name ?? '', r.intent?.name === 'AstSchalten' ? JSON.stringify(r.intent.slots?.zustand ?? null) : '')
  try {
    if (r.type === 'LaunchRequest') {
      return speak('Hallo! Was steht an? Oder frag mich, was heute los ist.', {
        end: false,
        reprompt: 'Sag zum Beispiel: wir müssen morgen den Müll rausbringen, oder: wir brauchen Milch.',
      })
    }
    if (r.type === 'SessionEndedRequest') return Response.json({ version: '1.0', response: {} })
    if (r.type !== 'IntentRequest' || !r.intent) return speak('Das habe ich nicht verstanden.')

    switch (r.intent.name) {
      case 'TodoAnlegen':
        return await addTodo(r.intent.slots)
      case 'WasStehtAn':
        return await whatsUp()
      case 'TimerStarten':
        return await startTimerBySpeech(r.intent.slots)
      case 'AstSchalten':
        return await setAst(r.intent.slots)
      case 'EinkaufHinzufuegen':
        return await addShopping(r.intent.slots?.artikel?.value)
      case 'MassageGewonnen':
        return await bookMassage(r.intent.slots, 1)
      case 'MassageEinloesen':
        return await bookMassage(r.intent.slots, -1)
      case 'MassagenStand':
        return await massageStatus(r.intent.slots)
      case 'PlaystationStarten':
        return await tvCommand('playstation')
      case 'FernseherAn':
        return await tvCommand('power_on')
      case 'DartSchauen':
        return await watchDarts()
      case 'SerieSchauen':
        return await watchSeries()
      case 'PlaylistSpielen':
        return await playOurs(r.intent.slots)
      case 'AMAZON.HelpIntent':
        return speak(
          'Sag einfach, was ansteht, zum Beispiel: wir müssen morgen den Müll rausbringen. Oder was fehlt: wir brauchen Milch. Oder frag: was steht heute an?',
          { end: false, reprompt: 'Was möchtest du tun?' },
        )
      case 'AMAZON.FallbackIntent':
        return speak('Das habe ich nicht verstanden. Sag zum Beispiel: wir müssen den Müll rausbringen, oder: wir brauchen Milch.', {
          end: false,
          reprompt: 'Was soll ich eintragen?',
        })
      case 'AMAZON.StopIntent':
      case 'AMAZON.CancelIntent':
      case 'AMAZON.NavigateHomeIntent':
        return speak('Bis später!')
      default:
        return speak('Das kann ich noch nicht. Sag zum Beispiel: trag Müll rausbringen ein.', {
          end: false,
          reprompt: 'Was soll ich eintragen?',
        })
    }
  } catch (e) {
    console.error(e)
    return speak('Da ist gerade etwas schiefgelaufen. Versuch es bitte gleich noch einmal.')
  }
})
