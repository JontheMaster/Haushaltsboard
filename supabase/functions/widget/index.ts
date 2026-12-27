// Daten fürs Handy-Widget (Scriptable am iPhone, KWGT an Android).
//   GET ?t=<geheimer Link aus widget_tokens> → kompakte Übersicht für diese Person (nur lesen),
//   inkl. nächstem Weg aus dem Kalender (rechnet transit jede Minute vor, Tabelle transit_plans)
//   &v=haus | bogen | foto → Daten für die gezeichneten Widgets (27.12.2026); nur `foto` bekommt das Bild, nur ohne `v` gibt es den Einkauf
//   `home` = was zuhause läuft, `life` = was die Szene sonst noch verändert (Regen gleich, Besuch, Müll, Jubiläum …), beides in jeder Ansicht
// Kein Login: das Widget kann sich nicht anmelden. Der Link ist pro Person und lässt sich in der App erneuern.
import { addDays, berlinDay, berlinMidnight, eventsOnDay, loadEvents, type CalendarEvent } from '../_shared/calendar.ts'
import { getItems } from '../_shared/bring.ts'
import { jubileesOn } from '../_shared/jubileeDates.ts'
import { adminClient, corsHeaders } from '../_shared/http.ts'
import { api, loadAccounts } from '../_shared/spotify.ts'
import { musicConfig } from '../_shared/spotifyConfig.ts'
import { widgetGames } from '../_shared/widgetSport.ts'

const db = adminClient()
const WEATHER =
  'https://api.open-meteo.com/v1/forecast?latitude=49.45&longitude=11.08' +
  '&current=temperature_2m,weather_code,is_day,snow_depth,cloud_cover,wind_speed_10m&hourly=temperature_2m,weather_code,precipitation_probability,is_day' +
  '&daily=temperature_2m_max,temperature_2m_min,weather_code,sunrise,sunset&timezone=Europe%2FBerlin&forecast_days=2'

const hhmm = (iso: string) =>
  new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))

function reply(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

async function weather() {
  try {
    const r = await fetch(WEATHER, { signal: AbortSignal.timeout(6000) })
    const d = await r.json()
    // die nächsten Stunden in 2-Stunden-Schritten (füllt das Widget, wenn wenig ansteht)
    const nowHour = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Berlin',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .format(new Date())
      .replace(', ', 'T')
    const start = (d.hourly.time as string[]).findIndex((t) => t.slice(0, 13) >= nowHour)
    const hours =
      start < 0
        ? []
        : [2, 4, 6, 8, 10]
            .map((o) => start + o)
            .filter((i) => i < d.hourly.time.length)
            .map((i) => ({
              hour: Number(String(d.hourly.time[i]).slice(11, 13)),
              temp: Math.round(d.hourly.temperature_2m[i]),
              code: d.hourly.weather_code[i],
              isDay: d.hourly.is_day[i] === 1,
              rain: d.hourly.precipitation_probability[i] ?? 0,
            }))
    return {
      hours,
      temp: Math.round(d.current.temperature_2m),
      code: d.current.weather_code,
      isDay: d.current.is_day === 1,
      // für die gezeichnete Szene: Wind (km/h), Wolken (%), Schneehöhe (cm)
      wind: Math.round(d.current.wind_speed_10m ?? 0),
      clouds: Math.round(d.current.cloud_cover ?? 0),
      snow: Math.round((d.current.snow_depth ?? 0) * 100),
      // Ortszeit „HH:MM“, für den Himmel in den gezeichneten Widgets
      sunrise: String(d.daily.sunrise[0]).slice(11, 16),
      sunset: String(d.daily.sunset[0]).slice(11, 16),
      max: Math.round(d.daily.temperature_2m_max[0]),
      min: Math.round(d.daily.temperature_2m_min[0]),
      tomorrow: { max: Math.round(d.daily.temperature_2m_max[1]), min: Math.round(d.daily.temperature_2m_min[1]), code: d.daily.weather_code[1] },
    }
  } catch {
    return null
  }
}

/** Termine dieser Person (eigene Kalender) ab jetzt: heute noch Kommendes/Laufendes, sonst morgen */
function upcoming(events: CalendarEvent[], name: string, today: string) {
  const mine = events.filter((e) => !e.who || e.who === name)
  const now = Date.now()
  const shape = (e: CalendarEvent, day: string) => ({
    day,
    title: e.title,
    allDay: e.allDay,
    // Ferien und Urlaub: sollen keinen Termin verdrängen
    leave: !!e.leave,
    time: e.allDay ? null : hhmm(e.start),
    end: e.allDay ? null : hhmm(e.end),
    // für den live mitlaufenden Countdown im Widget
    startIso: e.allDay ? null : e.start,
    endIso: e.allDay ? null : e.end,
    now: !e.allDay && Date.parse(e.start) <= now && Date.parse(e.end) > now,
  })
  const todayList = eventsOnDay(mine, today)
    .filter((e) => e.allDay || Date.parse(e.end) > now)
    .map((e) => shape(e, today))
  const tomorrow = addDays(today, 1)
  const tomorrowList = eventsOnDay(mine, tomorrow).map((e) => shape(e, tomorrow))
  // alle Termine mit Uhrzeit von heute, auch vergangene (Punkte auf dem Tagesbogen); „frei“ aus dem Schichtplan ist keiner
  const arc = eventsOnDay(mine, today)
    .filter((e) => !e.allDay && !e.shift?.free)
    .map((e) => ({ time: hhmm(e.start), startIso: e.start, endIso: e.end, color: e.color ?? 'blue' }))
  return { today: todayList, tomorrow: tomorrowList, arc }
}

type Leg = { walk: boolean; line: string; product: string; from: string; dep: string; delay: number | null; minutes?: number }
type PlanRow = {
  target: { title: string; start: string; place: { name: string } }
  trip: { leaveAt: string; stop: string; walk: number; legs: Leg[]; arrivalRt: string } | null
  status: 'ok' | 'tight' | 'late' | 'none'
  lateMin: number
}

/** Nächster Weg fürs Widget: wann los, womit, wohin. Nur wenn transit ihn gerade (< 10 Min) gerechnet hat. */
function tripOf(row: { plan: PlanRow | null; updated_at: string } | null) {
  if (!row?.plan || Date.now() - Date.parse(row.updated_at) > 10 * 60_000) return null
  const { target, trip, status, lateMin } = row.plan
  const rides = trip ? trip.legs.filter((l) => !l.walk) : []
  const first = rides[0]
  const depRt = first ? new Date(Date.parse(first.dep) + (first.delay ?? 0) * 60_000).toISOString() : null
  return {
    title: target.title,
    start: target.start,
    startTime: hhmm(target.start),
    place: target.place.name,
    status,
    lateMin,
    leaveAt: trip?.leaveAt ?? null,
    leaveTime: trip ? hhmm(trip.leaveAt) : null,
    arrival: trip ? hhmm(trip.arrivalRt) : null,
    walk: trip?.walk ?? null,
    line: first?.line ?? null,
    product: first?.product ?? null,
    from: first?.from ?? trip?.stop ?? null,
    dep: depRt,
    depTime: depRt ? hhmm(depRt) : null,
    delay: first?.delay ?? null,
    changes: Math.max(0, rides.length - 1),
  }
}

// ───────── Unser Haus: was läuft gerade? ─────────

const HOUR = 3600_000

/** Läuft Musik auf einem der Lautsprecher zuhause? (Kopfhörer unterwegs zählen nicht) Eine Minute gemerkt. */
let music: { at: number; value: { title: string; speaker: string } | null } | null = null
async function musicAtHome(config: unknown) {
  if (music && Date.now() - music.at < 60_000) return music.value
  const speakers = musicConfig(config).speakers
  let value: { title: string; speaker: string } | null = null
  if (speakers.length) {
    const found = await Promise.all(
      (await loadAccounts(db)).map(async (a) => {
        const r = await api(db, a, '/me/player').catch(() => null)
        if (!r || r.status !== 200) return null
        const d = await r.json().catch(() => null)
        const speaker = d?.is_playing ? speakers.find((x) => x.name === d.device?.name) : null
        return speaker ? { title: String(d.item?.name ?? 'Musik'), speaker: speaker.label } : null
      }),
    )
    value = found.find(Boolean) ?? null
  }
  music = { at: Date.now(), value }
  return value
}

async function home(today: string) {
  const now = Date.now()
  const nowIso = new Date(now).toISOString()
  const [{ data: mods }, { data: tv }, { data: film }, { data: drives }, { data: meals }] = await Promise.all([
    db.from('modules').select('id, enabled, config').in('id', ['ast', 'spotify', 'fernseher', 'filme', 'essensplan', 'nfc']),
    db.from('tv_state').select('playstation, playstation_since, screen, updated_at').eq('id', 1).maybeSingle(),
    db
      .from('movie_watched')
      .select('started_at, ends_at, movies(title)')
      .gt('ends_at', nowIso)
      .lte('started_at', nowIso)
      .order('started_at', { ascending: false })
      .limit(1),
    db
      .from('drives')
      .select('progress, eta, checked_at, delay_s, members(name, color)')
      .is('arrived_at', null)
      .is('cancelled_at', null)
      .gt('started_at', new Date(now - 3 * HOUR).toISOString()),
    db.from('meals').select('title, start_time, duration_min').eq('day', today).is('dismissed_at', null).not('start_time', 'is', null),
  ])
  const mod = (id: string) => (mods ?? []).find((m) => m.id === id && m.enabled)

  // dieselben Grenzen wie am Board: Ast 4 Std, PlayStation 8 Std
  const ast = mod('ast')?.config as { on?: boolean; at?: string | null } | undefined
  const astOn = !!ast?.on && (!ast.at || now - Date.parse(ast.at) < 4 * HOUR)
  const psOn = !!mod('fernseher') && tv?.playstation === 'on' && !!tv.playstation_since && now - Date.parse(tv.playstation_since) < 8 * HOUR
  const movie = mod('filme') ? ((film?.[0]?.movies as unknown as { title?: string } | null)?.title ?? null) : null
  // „an“ gilt nur, solange die Meldung frisch ist (der Fernseher meldet sich beim Ausschalten nicht immer ab)
  const screenOn = !!mod('fernseher') && tv?.screen === 'on' && now - Date.parse(tv.updated_at) < 3 * HOUR

  const nowMin = toMin(hhmm(nowIso))
  const cooking = mod('essensplan') ? (meals ?? []).find((m) => nowMin >= toMin(m.start_time!) && nowMin < toMin(m.start_time!) + (m.duration_min ?? 45)) : null
  const spotify = mod('spotify')
  const playing = spotify
    ? await Promise.race([musicAtHome(spotify.config), new Promise<null>((r) => setTimeout(() => r(null), 4000))]).catch(() => null)
    : null

  return {
    ast: astOn,
    music: playing,
    tv: psOn ? { kind: 'playstation', title: 'PlayStation' } : movie ? { kind: 'film', title: movie } : screenOn ? { kind: 'tv', title: 'Fernseher' } : null,
    cooking: cooking ? { title: cooking.title } : null,
    drives: mod('nfc')
      ? (drives ?? []).map((d) => {
          const who = d.members as unknown as { name: string; color: string } | null
          return {
            name: who?.name ?? '',
            color: who?.color ?? '',
            progress: d.progress,
            checkedAt: d.checked_at,
            etaIso: d.eta,
            eta: hhmm(d.eta),
            delayMin: Math.round((d.delay_s ?? 0) / 60),
          }
        })
      : [],
  }
}

// ───────── Was die Szene sonst noch verändert ─────────

const dayNo = (day: string) => Math.round(Date.parse(`${day}T12:00:00Z`) / 86_400_000)

/** Regen gleich, Besuch, Nachtmodus, Jubiläum, Erledigtes, Lebensmittel, „Mal wieder“, frischer Einkauf */
async function life(me: { id: string }, today: string) {
  const midnight = new Date(berlinMidnight(today)).toISOString()
  const [{ data: mods }, { data: set }, { data: radar }, { count: doneTodos }, { count: doneChores }, { data: fresh }, { count: bought }, { data: habits }] =
    await Promise.all([
      db.from('modules').select('id, config').in('id', ['nachtmodus', 'jubilaeum', 'nichtvergessen']).eq('enabled', true),
      db.from('settings').select('visit_mode, night_from, night_to, night_forced_until').limit(1).maybeSingle(),
      db.from('weather_radar').select('fetched_at, nowcast').eq('id', 1).maybeSingle(),
      db.from('todos').select('id', { count: 'exact', head: true }).gte('done_at', midnight).or(`assignee.eq.${me.id},assignee.is.null,done_by.eq.${me.id}`),
      db
        .from('chore_tasks')
        .select('id', { count: 'exact', head: true })
        .gte('done_at', midnight)
        .or(`assignee.eq.${me.id},assignee.is.null,done_by.eq.${me.id}`),
      db.from('fresh_items').select('label, expires_on').is('gone_at', null).lte('warn_on', today).order('expires_on').limit(3),
      db
        .from('bought_items')
        .select('id', { count: 'exact', head: true })
        .is('seen_at', null)
        .gte('bought_at', new Date(berlinMidnight(addDays(today, -1))).toISOString()),
      db
        .from('habits')
        .select('label, every_days, habit_log(done_on)')
        .or(`member.eq.${me.id},member.is.null`)
        .order('done_on', { referencedTable: 'habit_log', ascending: false })
        .limit(1, { referencedTable: 'habit_log' }),
    ])
  const mod = (id: string) => (mods ?? []).find((m) => m.id === id)
  const remember = !!mod('nichtvergessen')
  const since = (mod('jubilaeum')?.config as { since?: string } | undefined)?.since ?? ''

  // Regenradar: nur, solange die Messung frisch ist
  const now = radar?.nowcast as { state: 'dry' | 'soon' | 'now'; start_min: number | null; end_at: string | null; level: string | null } | null
  const at = Date.parse(radar?.fetched_at ?? '')
  const rain =
    now && Date.now() - at < 20 * 60_000
      ? {
          state: now.state,
          level: now.level,
          startIso: now.state === 'dry' ? null : new Date(at + (now.start_min ?? 0) * 60_000).toISOString(),
          endIso: now.end_at,
        }
      : null

  return {
    visit: set?.visit_mode === true,
    night:
      mod('nachtmodus') && set?.night_from && set.night_to
        ? { from: set.night_from.slice(0, 5), to: set.night_to.slice(0, 5), until: set.night_forced_until }
        : null,
    rain,
    jubilee: since ? (jubileesOn(since, today)[0]?.text ?? null) : null,
    done: (doneTodos ?? 0) + (doneChores ?? 0),
    fresh: remember ? (fresh ?? []).map((f) => ({ label: f.label, left: dayNo(f.expires_on) - dayNo(today) })) : [],
    bought: remember ? (bought ?? 0) : 0,
    habits: remember
      ? (habits ?? [])
          .filter((h) => {
            const last = (h.habit_log as { done_on: string }[])[0]?.done_on
            return !last || dayNo(today) - dayNo(last) >= h.every_days
          })
          .map((h) => h.label)
      : [],
  }
}

/** Foto des Tages. Nur Bilder, die auch Besuch sehen darf: Der Home-Bildschirm ist für andere sichtbar. */
async function photoOfDay(today: string) {
  const { data } = await db
    .from('photos')
    .select('id, path, width, height')
    .eq('active', true)
    .eq('show_in_visit', true)
    .order('taken_at', { ascending: false })
  if (!data?.length) return null
  const p = data[Math.floor(Date.parse(`${today}T12:00:00Z`) / 86_400_000) % data.length]
  const { data: link } = await db.storage.from('photos').createSignedUrl(p.path, 3600)
  return link ? { id: p.id, url: link.signedUrl, portrait: (p.height ?? 0) > (p.width ?? 0) } : null
}

/** Spiele von heute (Teams, denen ihr folgt) und Dart, nur wenn die Module an sind */
async function sportToday(today: string) {
  const { data: mods } = await db.from('modules').select('id, config').in('id', ['sport', 'dart']).eq('enabled', true)
  const sport = (mods ?? []).find((m) => m.id === 'sport')
  if (!sport) return []
  const follow = (sport.config as { follow?: string[] } | null)?.follow ?? []
  const [{ data: games }, { data: darts }] = await Promise.all([
    db
      .from('sport_games')
      .select('source, sport, comp, home, away, home_score, away_score, status, start_at, time_known, follows')
      // ab 5 Std vor Mitternacht: ein Abendspiel kann über Mitternacht laufen
      .gte('start_at', new Date(berlinMidnight(today) - 5 * HOUR).toISOString())
      .lt('start_at', new Date(berlinMidnight(addDays(today, 1))).toISOString()),
    mods!.some((m) => m.id === 'dart')
      ? db.from('darts_days').select('id, day, title, venue, description, sessions').gte('day', addDays(today, -1)).lte('day', today)
      : { data: [] },
  ])
  // deno-lint-ignore no-explicit-any
  return widgetGames((games ?? []) as any, follow, (darts ?? []) as any, new Date())
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  const query = new URL(req.url).searchParams
  const token = query.get('t') ?? ''
  const view = query.get('v') ?? ''
  if (!/^[0-9a-f]{48}$/.test(token)) return reply(req, { error: 'Link ungültig' }, 401)

  try {
    const { data: link } = await db.from('widget_tokens').select('member_id').eq('token', token).maybeSingle()
    if (!link) return reply(req, { error: 'Link ungültig oder erneuert' }, 401)
    const { data: me } = await db.from('members').select('id, name, color').eq('id', link.member_id).single()
    if (!me) return reply(req, { error: 'Unbekannt' }, 401)

    const today = berlinDay(new Date())
    // alles weglassen, was die Person nicht betrifft: eigene oder offene Aufgaben, die heute oder früher fällig sind
    const [wx, cal, { data: todos }, { data: chores }, { data: meals }, { data: planRow }, { data: timers }, shopping, house, photo, sport, scene] =
      await Promise.all([
        weather(),
        loadEvents({ all: true }).catch(() => null),
        db
          .from('todos')
          .select('title, assignee, due_date, moved_since, urgent')
          .is('done_at', null)
          .lte('due_date', today)
          .or(`assignee.eq.${me.id},assignee.is.null`)
          .order('due_date'),
        db
          .from('chore_tasks')
          .select('assignee, due_date, chore_rules(title, active, icon)')
          .is('done_at', null)
          .lte('due_date', today)
          .or(`assignee.eq.${me.id},assignee.is.null`)
          .order('due_date'),
        db.from('meals').select('title, start_time, day').eq('day', today).order('start_time', { nullsFirst: false }),
        db.from('transit_plans').select('plan, updated_at').eq('member_id', me.id).maybeSingle(),
        // laufende Timer (z. B. Waschmaschine) und die Einkaufsliste: füllen das Widget, wenn wenig ansteht
        db
          .from('timers')
          .select('label, started_at, ends_at')
          .is('finished_at', null)
          .is('cancelled_at', null)
          .gt('ends_at', new Date().toISOString())
          .order('ends_at'),
        view ? null : Promise.race([getItems(), new Promise<null>((r) => setTimeout(() => r(null), 4000))]).catch(() => null),
        home(today).catch((e) => (console.error('haus', e), null)),
        view === 'foto' ? photoOfDay(today).catch(() => null) : null,
        sportToday(today).catch((e) => (console.error('sport', e), [])),
        life(me, today).catch((e) => (console.error('szene', e), null)),
      ])

    const choreItems = (chores ?? [])
      .filter((c) => (c.chore_rules as { active?: boolean } | null)?.active !== false)
      .map((c) => ({
        title: (c.chore_rules as { title?: string } | null)?.title ?? 'Putzen',
        open: !c.assignee,
        chore: true,
        late: c.due_date < today,
        icon: (c.chore_rules as { icon?: string } | null)?.icon ?? 'Sparkles',
        urgent: false,
      }))
    // pro Putz-Regel nur einmal (wie auf dem Board)
    const seen = new Set<string>()
    const choresUnique = choreItems.filter((c) => (seen.has(c.title) ? false : (seen.add(c.title), true)))
    const todoItems = (todos ?? []).map((t) => ({
      title: t.title,
      open: !t.assignee,
      chore: false,
      late: !!t.moved_since || (t.due_date ?? today) < today,
      icon: null as string | null,
      urgent: t.urgent === true,
    }))
    // Dringendes zuerst, wie überall auf dem Board
    const items = [...todoItems, ...choresUnique].sort((a, b) => Number(b.urgent) - Number(a.urgent))

    const nowHHMM = hhmm(new Date().toISOString())
    const meal = (meals ?? []).find((m) => !m.start_time || m.start_time.slice(0, 5) >= addMinutes(nowHHMM, -60)) ?? null

    return reply(req, {
      name: me.name,
      color: me.color,
      today,
      updated: new Date().toISOString(),
      weather: wx,
      events: cal ? upcoming(cal.events, me.name, today) : null,
      todos: { count: items.length, items: items.slice(0, 6), icons: [...new Set(choresUnique.map((c) => c.icon))] },
      meal: meal ? { title: meal.title, time: meal.start_time ? meal.start_time.slice(0, 5) : null } : null,
      trip: tripOf(planRow as { plan: PlanRow | null; updated_at: string } | null),
      timers: (timers ?? []).map((t) => ({ label: t.label, startIso: t.started_at, endIso: t.ends_at, end: hhmm(t.ends_at) })),
      shopping: shopping ? { count: shopping.items.length, items: shopping.items.slice(0, 4).map((i) => i.name) } : null,
      sport,
      home: house,
      life: scene,
      ...(view === 'foto' ? { photo } : {}),
    })
  } catch (e) {
    console.error(e)
    return reply(req, { error: 'Gerade nicht erreichbar' }, 500)
  }
})

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

/** „HH:MM“ plus Minuten (für „Essen noch dran?“), ohne Tageswechsel */
function addMinutes(t: string, min: number): string {
  const total = Math.max(0, Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) + min)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}
