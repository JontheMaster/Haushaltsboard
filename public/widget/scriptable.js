// Haushaltsboard-Widget für Scriptable (iPhone). Wird vom kleinen Start-Skript geladen, das in Scriptable liegt
// (App → Alle Funktionen → Handy-Widget). TOKEN kommt von dort. Größen: klein, mittel, groß.
// Änderungen hier wirken beim nächsten Aktualisieren des Widgets von selbst.
//
// Das Widget passt sich an: oben steht immer, was gerade am wichtigsten ist („Fokus“):
//   Weg (ab 1 Std vor dem Losgehen) > laufender/gleich beginnender Termin > Kochen > abends: morgen > sonst: der Tag.
//
// Dazu drei gezeichnete Widgets (27.12.2026), gewählt über „Widget bearbeiten → Parameter“: haus, bogen, foto. Leer = Übersicht.

const API = 'https://cdfjglisfkhbkrklkxek.supabase.co/functions/v1/widget?t='
const APP = 'https://jonthemaster.github.io/Haushaltsboard/'

// Farben wie das Board, Design „Campfire“ (hell / dunkel)
const dyn = (light, dark) => Color.dynamic(new Color(light), new Color(dark))
const PALETTE = {
  bgTop: ['#FFFFFF', '#1E2824'],
  bgBottom: ['#EEF2EA', '#121917'],
  card: ['#F4EDE4', '#26302C'],
  ink: ['#1D2925', '#EEF2EC'],
  muted: ['#55635D', '#A2AFA8'],
  accent: ['#A84E1C', '#F4BE82'],
  accentSoft: ['#FCEBDC', '#3D2C19'],
  me: ['#2F5D86', '#A9C7E6'],
  ok: ['#4A7034', '#BCD49A'],
  okSoft: ['#E3EDD8', '#24301A'],
  warn: ['#8A6A12', '#ECD18A'],
  warnSoft: ['#F6ECCB', '#383017'],
  late: ['#B3412F', '#F0897A'],
  lateSoft: ['#F8DEDA', '#3A1E1C'],
}
const C = Object.fromEntries(Object.entries(PALETTE).map(([k, [light, dark]]) => [k, dyn(light, dark)]))
// auf gezeichneten Bildern steht immer helle Schrift
const ON_PICTURE = { ...Object.fromEntries(Object.entries(PALETTE).map(([k, [, dark]]) => [k, new Color(dark)])), muted: new Color('#C6D0CA') }

// Aussehen aus dem Feld „Parameter“ des Widgets; beim Antippen von „Abspielen“ in Scriptable fragt es nach
const VIEWS = { haus: 'Unser Haus', bogen: 'Tagesbogen', foto: 'Foto des Tages' }
let view = Object.keys(VIEWS).find((v) => String(args.widgetParameter || '').toLowerCase().includes(v)) || ''
let family = config.widgetFamily || 'medium'
if (!config.runsInWidget) {
  const ask = new Alert()
  ask.title = 'Vorschau'
  ask.message = 'Den Namen trägst du später im Widget bei „Parameter“ ein: haus, bogen oder foto.'
  for (const v of Object.keys(VIEWS)) ask.addAction(VIEWS[v])
  ask.addAction('Übersicht')
  ask.addCancelAction('Abbrechen')
  const i = await ask.presentSheet()
  if (i < 0) return
  view = Object.keys(VIEWS)[i] || ''
  if (view === 'haus') family = 'large'
}
if (view) Object.assign(C, ON_PICTURE)

const small = family === 'small'
const large = family === 'large'
const fm = FileManager.local()
const cachePath = fm.joinPath(fm.documentsDirectory(), view ? `haushaltsboard-daten-${view}.json` : 'haushaltsboard-daten.json')
const now = new Date()

// ───────── Daten ─────────

async function load() {
  try {
    const req = new Request(API + TOKEN + (view ? `&v=${view}` : ''))
    req.timeoutInterval = 20
    const data = await req.loadJSON()
    if (data && !data.error) {
      fm.writeString(cachePath, JSON.stringify(data))
      return { data, stale: false }
    }
    if (data && data.error) return { error: data.error }
  } catch (e) {
    // offline: letzter Stand
  }
  if (fm.fileExists(cachePath)) return { data: JSON.parse(fm.readString(cachePath)), stale: true }
  return { error: 'Keine Verbindung' }
}

const at = (iso) => (iso ? new Date(iso) : null)
const minsUntil = (d) => (d ? (d.getTime() - now.getTime()) / 60000 : Infinity)

// Termine nach der aktuellen Uhrzeit beurteilen (die Daten können bis zu 30 Min alt sein)
const isOver = (e) => !e.allDay && minsUntil(at(e.endIso)) <= 0
const isRunning = (e) => !e.allDay && minsUntil(at(e.startIso)) <= 0 && !isOver(e)
/** Morgen: erster Termin mit Uhrzeit, sonst ein ganztägiger (Ferien und Urlaub zuletzt) */
const firstTomorrow = (data) => {
  const list = (data.events && data.events.tomorrow) || []
  return list.find((e) => !e.allDay) || list.find((e) => !e.leave) || list[0]
}
const todayLeft = (data) => ((data.events && data.events.today) || []).filter((e) => !isOver(e))

// Spiele von heute: laufende, kommende und Ergebnisse (Reihenfolge kommt vom Server). Alte Daten (offline) zählen nicht als live.
const fresh = (data) => !!data.updated && now.getTime() - Date.parse(data.updated) < 20 * 60000
const gamesToday = (data) => (data.sport || []).filter((g) => minsUntil(at(g.startIso)) > -12 * 60)
const liveGames = (data) => (fresh(data) ? gamesToday(data).filter((g) => g.state === 'live') : [])
const nextGames = (data) => gamesToday(data).filter((g) => g.state === 'next' && minsUntil(at(g.startIso)) > 0)
const doneGames = (data) => gamesToday(data).filter((g) => g.state === 'done')
const GAME_ICON = { football: 'soccerball', basketball: 'basketball.fill', handball: 'figure.handball', icehockey: 'hockey.puck.fill', darts: 'target' }
/** „Nürnberg 57:58 Heidelberg“, ohne Stand „Nürnberg – Heidelberg“ */
const scoreLine = (g) => (g.score ? g.title.replace(' – ', ` ${g.score} `) : g.title)
/** Uhrzeit der Daten: Das iPhone aktualisiert selten, der Spielstand ist nie sekundengenau */
const clock = (date) => {
  const df = new DateFormatter()
  df.dateFormat = 'HH:mm'
  return df.string(date)
}
const asOf = (data) => clock(new Date(data.updated))

/** Was ist gerade am wichtigsten? */
function pickFocus(data) {
  const t = data.trip
  if (t && t.leaveAt) {
    const leave = minsUntil(at(t.leaveAt))
    const dep = minsUntil(at(t.dep))
    // ab 1 Stunde vor dem Losgehen, bis die Bahn weg ist (Entscheidung Jonathan 10.10.2026)
    if (leave < 60 && dep > -1) return { kind: 'trip', trip: t }
  }
  const timed = todayLeft(data).filter((e) => !e.allDay)
  const running = timed.find(isRunning)
  if (running) return { kind: 'event', event: running, now: true }
  const soon = timed.find((e) => minsUntil(at(e.startIso)) > 0 && minsUntil(at(e.startIso)) <= 60)
  if (soon) return { kind: 'event', event: soon, now: false }
  if (data.meal && data.meal.time) {
    const [h, m] = data.meal.time.split(':').map(Number)
    const d = new Date(now)
    d.setHours(h, m, 0, 0)
    const mins = minsUntil(d)
    if (mins <= 45 && mins > -30) return { kind: 'meal', meal: data.meal, at: d }
  }
  if (now.getHours() >= 20) return { kind: 'tomorrow' }
  return { kind: 'day' }
}

// ───────── Bausteine ─────────

function weatherSymbol(code, isDay) {
  if (code === 0) return isDay ? 'sun.max.fill' : 'moon.stars.fill'
  if (code <= 2) return isDay ? 'cloud.sun.fill' : 'cloud.moon.fill'
  if (code === 3) return 'cloud.fill'
  if (code <= 48) return 'cloud.fog.fill'
  if (code <= 57) return 'cloud.drizzle.fill'
  if (code <= 67 || (code >= 80 && code <= 82)) return 'cloud.rain.fill'
  if (code <= 77 || code === 85 || code === 86) return 'cloud.snow.fill'
  return 'cloud.bolt.rain.fill'
}

function vehicleSymbol(product) {
  const p = (product || '').toLowerCase()
  if (p.includes('bus')) return 'bus.fill'
  if (p.includes('u-bahn') || p.includes('straßenbahn') || p.includes('tram')) return 'tram.fill'
  if (p.includes('bahn') || p.includes('zug') || p.includes('regional')) return 'train.side.front.car'
  return 'tram.fill'
}

function symbol(stack, name, size, color) {
  // ältere iPhones kennen nicht jedes Symbol
  const sf = SFSymbol.named(name) || SFSymbol.named('circle.fill')
  const img = stack.addImage(sf.image)
  img.imageSize = new Size(size, size)
  img.tintColor = color
  return img
}

function text(stack, value, font, color, lines = 1) {
  const t = stack.addText(String(value))
  t.font = font
  t.textColor = color
  t.lineLimit = lines
  return t
}

function hstack(parent, spacing = 5) {
  const s = parent.addStack()
  s.layoutHorizontally()
  s.centerAlignContent()
  s.spacing = spacing
  return s
}

function vstack(parent, spacing = 2) {
  const s = parent.addStack()
  s.layoutVertically()
  s.spacing = spacing
  return s
}

const F = {
  eyebrow: Font.boldRoundedSystemFont(11),
  big: Font.boldRoundedSystemFont(small ? 26 : 28),
  title: Font.semiboldRoundedSystemFont(small ? 14 : 15),
  body: Font.mediumRoundedSystemFont(13),
  small: Font.mediumRoundedSystemFont(12),
  tiny: Font.regularRoundedSystemFont(10),
  time: Font.semiboldRoundedSystemFont(12),
}

/** kleine Kopfzeile über einem Block: Symbol + Wort in Akzentfarbe */
function eyebrow(stack, sym, label, color = C.accent) {
  const r = hstack(stack, 4)
  symbol(r, sym, 11, color)
  text(r, label.toUpperCase(), F.eyebrow, color)
  return r
}

/** Pille, z. B. „knapp“ */
function chip(stack, label, fg, bg) {
  const c = stack.addStack()
  c.backgroundColor = bg
  c.cornerRadius = 7
  c.setPadding(2, 6, 2, 6)
  text(c, label, F.eyebrow, fg)
  return c
}

/** Zeitpunkt, der sich im Widget von selbst mitzählt („in 12 Min.“) */
function liveRelative(stack, date, font, color) {
  const d = stack.addDate(date)
  d.applyRelativeStyle()
  d.font = font
  d.textColor = color
  d.lineLimit = 1
  d.minimumScaleFactor = 0.7
  return d
}

// ───────── Fokus-Karten ─────────

function tripCard(parent, t) {
  const status = {
    ok: ['pünktlich', C.ok, C.okSoft],
    tight: ['knapp', C.warn, C.warnSoft],
    late: [`+${t.lateMin} Min`, C.late, C.lateSoft],
    none: ['keine Verbindung', C.late, C.lateSoft],
  }[t.status] || ['', C.muted, C.card]

  const head = hstack(parent, 4)
  eyebrow(head, 'figure.walk', 'Los')
  head.addSpacer()
  if (!small || t.status !== 'ok') chip(head, status[0], status[1], status[2])
  parent.addSpacer(2)

  const leave = at(t.leaveAt)
  if (minsUntil(leave) <= 0) text(parent, 'Jetzt los!', F.big, C.accent)
  else liveRelative(parent, leave, F.big, C.ink)
  text(parent, `um ${t.leaveTime}`, F.small, C.muted)
  parent.addSpacer(small ? 4 : 6)

  if (t.line) {
    const r = hstack(parent, 5)
    symbol(r, vehicleSymbol(t.product), 13, C.accent)
    text(r, `${t.line} · ${t.depTime}`, F.time, C.ink)
    if (t.delay) text(r, `+${t.delay}`, F.time, C.late)
    if (!small) text(r, `ab ${t.from}`, F.small, C.muted)
  }
  const r2 = hstack(parent, 4)
  symbol(r2, 'mappin.and.ellipse', 11, C.muted)
  text(r2, small ? t.title : `${t.title} · ${t.startTime}`, F.small, C.muted)
}

function eventCard(parent, e, running) {
  eyebrow(parent, 'calendar', running ? 'Jetzt' : 'Gleich')
  parent.addSpacer(2)
  if (running) text(parent, `bis ${e.end}`, F.big, C.ink)
  else liveRelative(parent, at(e.startIso), F.big, C.ink)
  parent.addSpacer(2)
  text(parent, e.title, F.title, C.ink, 2)
  if (!running) text(parent, `um ${e.time}`, F.small, C.muted)
}

function mealCard(parent, f) {
  eyebrow(parent, 'fork.knife', 'Kochen')
  parent.addSpacer(2)
  if (minsUntil(f.at) <= 0) text(parent, 'Jetzt', F.big, C.accent)
  else liveRelative(parent, f.at, F.big, C.ink)
  parent.addSpacer(2)
  text(parent, f.meal.title, F.title, C.ink, 2)
}

function dayCard(parent, data) {
  const df = new DateFormatter()
  df.locale = 'de_DE'
  df.dateFormat = small ? 'EEE d. MMM' : 'EEEE, d. MMM'
  eyebrow(parent, 'sun.horizon.fill', df.string(now))
  parent.addSpacer(2)
  if (data.weather) {
    const r = hstack(parent, 6)
    symbol(r, weatherSymbol(data.weather.code, data.weather.isDay), 24, C.accent)
    text(r, `${data.weather.temp}°`, F.big, C.ink)
    text(r, `bis ${data.weather.max}°`, F.small, C.muted)
  }
  parent.addSpacer(4)
  const next = nextTimed(data)
  if (next) {
    const r = hstack(parent, 5)
    text(r, next.time, F.time, C.me)
    text(r, next.title, F.body, C.ink)
  } else {
    text(parent, 'Heute keine Termine mehr', F.small, C.muted).minimumScaleFactor = 0.7
  }
}

/** nächster Termin mit Uhrzeit, der noch nicht vorbei ist (steht in der Tageskarte, nicht noch mal in der Liste) */
const nextTimed = (data) => todayLeft(data).find((e) => !e.allDay)

function tomorrowCard(parent, data) {
  eyebrow(parent, 'moon.stars.fill', 'Morgen')
  parent.addSpacer(2)
  const w = data.weather && data.weather.tomorrow
  if (w) {
    const r = hstack(parent, 6)
    symbol(r, weatherSymbol(w.code, true), 22, C.accent)
    text(r, `${w.max}°`, F.big, C.ink)
    text(r, `nachts ${w.min}°`, F.small, C.muted)
  }
  parent.addSpacer(4)
  const t = data.trip
  if (t && t.leaveTime) {
    const r = hstack(parent, 5)
    symbol(r, 'figure.walk', 12, C.accent)
    text(r, `Los ${t.leaveTime}`, F.time, C.accent)
    text(r, t.title, F.body, C.ink)
    return
  }
  const first = firstTomorrow(data)
  if (first) {
    const r = hstack(parent, 5)
    text(r, first.allDay ? 'Ganztags' : first.time, F.time, C.me)
    text(r, first.title, F.body, C.ink)
  } else {
    text(parent, 'Morgen keine Termine', F.small, C.muted)
  }
}

function focusCard(parent, data, focus) {
  if (focus.kind === 'trip') tripCard(parent, focus.trip)
  else if (focus.kind === 'event') eventCard(parent, focus.event, focus.now)
  else if (focus.kind === 'meal') mealCard(parent, focus)
  else if (focus.kind === 'tomorrow') tomorrowCard(parent, data)
  else dayCard(parent, data)
}

// ───────── Liste daneben / darunter ─────────

function agendaRow(parent, timeLabel, title, timeColor = C.me) {
  const r = hstack(parent, 6)
  const t = text(r, timeLabel, F.time, timeColor)
  t.minimumScaleFactor = 0.8
  text(r, title, F.body, C.ink)
}

/** Spiel als Zeile: läuft = Stand in Akzentfarbe, kommt = Uhrzeit, vorbei = Ergebnis gedämpft */
function gameRow(parent, g) {
  const r = hstack(parent, 6)
  const live = g.state === 'live'
  symbol(r, GAME_ICON[g.kind], 11, live ? C.accent : C.muted)
  if (!large) {
    // schmale Spalte: alles in einem Text, der etwas kleiner werden darf, sonst wird der Stand abgeschnitten
    const label = text(r, g.state === 'next' ? `${g.time} ${g.title}` : scoreLine(g), F.body, live ? C.accent : g.state === 'done' ? C.muted : C.ink)
    label.minimumScaleFactor = 0.7
    return
  }
  if (g.state === 'next') text(r, g.time, F.time, C.accent)
  else if (g.score) text(r, g.score, F.time, live ? C.accent : C.muted)
  else if (live) text(r, 'Live', F.time, C.accent)
  text(r, g.title, F.body, g.state === 'done' ? C.muted : C.ink)
}

function agenda(parent, data, focus, maxRows) {
  let rows = 0
  // laufende Timer zuerst (mit Countdown), sie sind das Dringendste
  for (const t of data.timers || []) {
    if (rows >= maxRows) break
    timerRow(parent, t)
    rows++
    parent.addSpacer(4)
  }
  const add = (fn) => {
    if (rows >= maxRows) return
    fn()
    rows++
    parent.addSpacer(4)
  }
  const row = (x) =>
    add(() => {
      const r = hstack(parent, 6)
      symbol(r, x.sym, 11, x.color)
      text(r, x.label, F.body, C.ink)
      if (x.end) {
        r.addSpacer()
        text(r, x.end, F.time, C.accent)
      }
    })
  // Szene: jemand kommt heim, gleich Regen, Feste, Lebensmittel
  const notes = lifeRows(data, sceneOf(data))
  const home = data.home ? homeRows(data, []) : []
  for (const x of home.filter((h) => h.sym === 'car.fill')) row(x)
  for (const x of notes.slice(0, large ? 2 : 1)) row(x)
  const evening = focus.kind === 'tomorrow'
  const listed = evening ? (data.events && data.events.tomorrow) || [] : todayLeft(data)
  // Ferien und Urlaub nur, wenn sonst nichts ansteht, und dann nur eine Zeile
  const plans = listed.filter((e) => !e.leave)
  const events = plans.length ? plans : listed.slice(0, 1)
  // was die Karte schon zeigt, nicht doppelt
  const tomorrowFirst = !(data.trip && data.trip.leaveTime) ? firstTomorrow(data) : null
  const shown = focus.shown !== undefined ? focus.shown : focus.kind === 'event' ? focus.event : focus.kind === 'day' ? nextTimed(data) : evening ? tomorrowFirst : null
  for (const e of events) {
    if (shown && e.title === shown.title && e.time === shown.time) continue
    const running = !evening && isRunning(e)
    add(() => agendaRow(parent, e.allDay ? 'Ganzt.' : running ? 'Jetzt' : e.time, e.title, running ? C.accent : C.me))
  }
  // Sport: was läuft oder heute noch kommt; im mittleren Widget nur eins, sonst bleibt kein Platz für Todos
  const games = [...liveGames(data), ...nextGames(data)].filter((g) => !focus.game || g.title !== focus.game.title)
  for (const g of games.slice(0, large ? 3 : 1)) add(() => gameRow(parent, g))
  if (!evening && data.meal && focus.kind !== 'meal') {
    add(() => {
      const r = hstack(parent, 6)
      symbol(r, 'fork.knife', 11, C.accent)
      text(r, data.meal.time ? `${data.meal.time} ${data.meal.title}` : data.meal.title, F.body, C.ink)
    })
  }
  const todos = data.todos
  if (todos && todos.count) {
    add(() => {
      const r = hstack(parent, 6)
      symbol(r, 'checklist', 11, C.accent)
      const first = todos.items[0]
      text(r, todos.count === 1 ? first.title : `${todos.count} Todos · ${first.title}`, F.body, C.ink)
    })
    if (large) {
      for (const item of todos.items.slice(1, 5)) {
        add(() => {
          const r = hstack(parent, 6)
          text(r, '○', F.small, item.late ? C.late : C.muted)
          text(r, item.title, F.body, C.ink)
        })
      }
    }
  } else if (rows < maxRows) {
    add(() => {
      const r = hstack(parent, 6)
      symbol(r, 'checkmark.circle.fill', 11, C.ok)
      text(r, data.life && data.life.done ? 'Alles erledigt für heute' : 'Keine Todos für heute', F.body, C.muted)
    })
  }
  // Rest auffüllen, damit das Widget nicht leer wirkt: was zuhause läuft, Ergebnisse von heute, Einkauf, morgen früh
  for (const x of home.filter((h) => h.sym !== 'car.fill' && !(h.sym === 'fork.knife' && data.meal))) row(x)
  for (const g of doneGames(data).slice(0, large ? 2 : 1)) add(() => gameRow(parent, g))
  const shop = data.shopping
  if (shop && shop.count) {
    add(() => {
      const r = hstack(parent, 6)
      symbol(r, 'cart', 11, C.accent)
      text(r, `${shop.count} im Einkauf · ${shop.items.slice(0, 3).join(', ')}`, F.body, C.ink)
    })
  }
  for (const x of notes.slice(large ? 2 : 1)) row(x)
  const first = firstTomorrow(data)
  if (!evening && first) {
    add(() => {
      const r = hstack(parent, 6)
      symbol(r, 'moon.stars', 11, C.muted)
      text(r, `Morgen ${first.allDay ? '' : first.time + ' '}${first.title}`, F.body, C.muted)
    })
  }
  return rows
}

/** Laufender Timer (z. B. Waschmaschine): Name und Restzeit, die von selbst runterzählt */
function timerRow(parent, t) {
  const r = hstack(parent, 6)
  r.centerAlignContent()
  symbol(r, /w(a|ä)sch|trockner/i.test(t.label) ? 'washer' : 'timer', 12, C.accent)
  text(r, t.label, F.body, C.ink)
  r.addSpacer()
  const d = r.addDate(new Date(t.endIso))
  d.applyTimerStyle()
  d.font = F.time
  d.textColor = C.accent
  d.lineLimit = 1
  d.rightAlignText()
  return r
}

/** Wetter der nächsten Stunden als kleine Leiste (Uhrzeit, Symbol, Grad, Regen ab 30 %) */
function hourStrip(parent, hours, n) {
  const strip = parent.addStack()
  strip.layoutHorizontally()
  strip.backgroundColor = C.card
  strip.cornerRadius = 12
  strip.setPadding(6, 8, 6, 8)
  hours.slice(0, n).forEach((h, i) => {
    if (i) strip.addSpacer()
    const col = strip.addStack()
    col.layoutVertically()
    col.centerAlignContent()
    text(col, `${h.hour} Uhr`, F.tiny, C.muted)
    col.addSpacer(2)
    const r = hstack(col, 3)
    symbol(r, weatherSymbol(h.code, h.isDay), 12, h.rain >= 50 ? C.me : C.accent)
    text(r, `${h.temp}°`, F.time, C.ink)
    if (h.rain >= 30) text(col, `${h.rain} %`, F.tiny, C.me)
  })
  return strip
}

function footer(parent, data, stale) {
  const df = new DateFormatter()
  df.dateFormat = 'HH:mm'
  const when = df.string(data.updated ? new Date(data.updated) : now)
  text(parent, stale ? `offline · ${when}` : when, F.tiny, C.muted)
}

// ───────── Gezeichnete Widgets: Haus, Bogen, Foto (27.12.2026) ─────────
// Bild = Hintergrund (DrawContext), Texte liegen als echte Widget-Texte darüber, damit Countdowns weiterlaufen.

/** Breite × Höhe der Widgets je nach iPhone (Scriptable verrät sie nicht); unbekannt = nächstkleineres Gerät */
function widgetSize() {
  const s = Device.screenSize()
  const width = Math.min(s.width, s.height)
  const height = Math.max(s.width, s.height)
  const table = [
    // Breite, Höhe des Bildschirms → klein, Breite mittel/groß, Höhe groß
    [428, 900, 170, 364, 382],
    [414, 890, 169, 360, 379],
    [414, 0, 159, 348, 357],
    [390, 0, 158, 338, 354],
    [375, 800, 155, 329, 345],
    [375, 0, 148, 321, 324],
    [360, 0, 155, 329, 345],
    [0, 0, 141, 292, 311],
  ]
  const [, , side, wide, tall] = table.find(([w, h]) => width >= w && height >= h)
  return new Size(small ? side : wide, large ? tall : side)
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')

/** Zeichenstift mit eigenem Maßstab: Koordinaten wie in einer SVG (Pfade mit M L Q C Z, nur Großbuchstaben) */
function pen(ctx, s = 1, ox = 0, oy = 0) {
  const X = (x) => ox + x * s
  const Y = (y) => oy + y * s
  const col = (c, a = 1) => new Color(c, a)
  const parse = (d) => {
    const path = new Path()
    const ends = []
    let closed = false
    for (const [, cmd, rest] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
      const n = (rest.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number)
      const pts = []
      for (let i = 0; i < n.length; i += 2) pts.push(new Point(X(n[i]), Y(n[i + 1])))
      if (cmd === 'M') path.move(pts[0])
      else if (cmd === 'L') pts.forEach((p) => path.addLine(p))
      else if (cmd === 'Q') path.addQuadCurve(pts[1], pts[0])
      else if (cmd === 'C') path.addCurve(pts[2], pts[0], pts[1])
      else (closed = true), path.closeSubpath()
      if (pts.length) ends[cmd === 'M' ? 0 : 1] = pts[pts.length - 1]
    }
    return { path, ends: closed ? [] : ends }
  }
  const p = {
    at: (dx, dy, k = 1) => pen(ctx, s * k, X(dx), Y(dy)),
    rect(x, y, w, h, c, a) {
      ctx.setFillColor(col(c, a))
      ctx.fillRect(new Rect(X(x), Y(y), w * s, h * s))
    },
    round(x, y, w, h, r, c, a) {
      const path = new Path()
      path.addRoundedRect(new Rect(X(x), Y(y), w * s, h * s), r * s, r * s)
      ctx.addPath(path)
      ctx.setFillColor(col(c, a))
      ctx.fillPath()
    },
    dot(x, y, r, c, a) {
      ctx.setFillColor(col(c, a))
      ctx.fillEllipse(new Rect(X(x - r), Y(y - r), 2 * r * s, 2 * r * s))
    },
    oval(x, y, rx, ry, c, a) {
      ctx.setFillColor(col(c, a))
      ctx.fillEllipse(new Rect(X(x - rx), Y(y - ry), 2 * rx * s, 2 * ry * s))
    },
    fill(d, c, a) {
      ctx.addPath(parse(d).path)
      ctx.setFillColor(col(c, a))
      ctx.fillPath()
    },
    /** Linie mit runden Enden (DrawContext kennt nur gerade) */
    line(d, width, c, a) {
      const { path, ends } = parse(d)
      ctx.addPath(path)
      ctx.setStrokeColor(col(c, a))
      ctx.setLineWidth(width * s)
      ctx.strokePath()
      // durchsichtige Linien ohne runde Enden, sonst sieht man die Überlappung
      if (a !== undefined && a < 1) return
      ctx.setFillColor(col(c))
      for (const e of ends) ctx.fillEllipse(new Rect(e.x - (width * s) / 2, e.y - (width * s) / 2, width * s, width * s))
    },
  }
  return p
}

/** iOS zeigt zu große Bilder im Widget gar nicht an (Grenze je nach iPhone ab ca. 718.000 Pixel, beobachtet) */
const MAX_PIXELS = 650000

/** Zeichenfläche mit festem Maßstab `k` (Pixel pro Punkt): 3-fach scharf, das große Widget 2-fach, sonst bleibt es leer */
function canvas({ width, height }) {
  const k = width * height * 9 <= MAX_PIXELS ? 3 : 2
  const ctx = new DrawContext()
  ctx.size = new Size(width * k, height * k)
  ctx.opaque = true
  ctx.respectScreenScale = false
  return { ctx, k }
}

// ───────── Szene: was gerade los ist (27.12.2026, Wunsch Jonathan: „dass man das Gefühl bekommt, das Widget lebt“) ─────────
// iOS spielt in Widgets keine Animationen ab, live laufen nur Countdowns. Darum zeichnet jede Aktualisierung die Szene neu:
// Wolken sind weitergezogen, Tropfen fallen woanders, die Katze sitzt an einem anderen Platz, der Bus ist näher.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const minutesOf = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const NOW_MIN = now.getHours() * 60 + now.getMinutes()
/** zählt alle 5 Minuten weiter: Zufall, der sich mit jeder Aktualisierung ändert, bzw. immer gleich bleibt */
const TICK = Math.floor(now.getTime() / 300000)
const frac = (x) => x - Math.floor(x)
const rnd = (i) => frac(Math.sin(i * 12.9898 + (TICK % 1000) * 78.233) * 43758.5453)
const same = (i) => frac(Math.sin(i * 12.9898 + 4.1) * 43758.5453)

// durchgehend so dunkel, dass weiße Schrift überall gut lesbar bleibt
const SKY = {
  day: { top: '#28587C', bottom: '#417A98', wall: '#8A7565', off: '#4A4844' },
  dawn: { top: '#33406B', bottom: '#A2604F', wall: '#6E5A55', off: '#34313A' },
  dusk: { top: '#2A2744', bottom: '#94502F', wall: '#665149', off: '#302B2D' },
  night: { top: '#0F1722', bottom: '#1C2B3B', wall: '#4B413E', off: '#26262A' },
}
const blend = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], t)]))
const HILLS = { winter: '#47604F', spring: '#3C7345', summer: '#2F6345', autumn: '#6A5A33' }

const isRain = (c) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95
const isSnow = (c) => (c >= 71 && c <= 77) || c === 85 || c === 86

/** Ostersonntag (Gauß) */
function easter(y) {
  const a = y % 19
  const b = Math.floor(y / 100)
  const c = y % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1)
}

/** Besondere Tage: verändern Haus und Garten */
function specialDay() {
  const d = now.getDate()
  const m = now.getMonth() + 1
  const md = m * 100 + d
  if ((md === 1231 && now.getHours() >= 17) || (md === 101 && now.getHours() < 4)) return 'silvester'
  if (md >= 1224 && md <= 1226) return 'weihnachten'
  if (m === 12 || md <= 106) return 'advent'
  if (md === 1031) return 'halloween'
  if (md === 1111) return 'laterne'
  const e = easter(now.getFullYear())
  const diff = Math.round((new Date(now.getFullYear(), m - 1, d) - e) / 86400000)
  if (diff >= -2 && diff <= 1) return 'ostern'
  return null
}

/** Nachtmodus vom Board: schläft das Haus gerade? */
function isAsleep(night) {
  if (!night) return false
  if (night.until && minsUntil(at(night.until)) > 0) return true
  const a = minutesOf(night.from)
  const b = minutesOf(night.to)
  return a > b ? NOW_MIN >= a || NOW_MIN < b : NOW_MIN >= a && NOW_MIN < b
}

/** Alles, was die Zeichnung verändert, an einer Stelle */
function sceneOf(data) {
  const wx = data.weather || {}
  const life = data.life || {}
  const up = wx.sunrise ? minutesOf(wx.sunrise) : 420
  const down = wx.sunset ? minutesOf(wx.sunset) : 1140
  // 0 = Nacht, 1 = Tag, weich über anderthalb Stunden; `glow` = wie nah am Sonnenauf- oder -untergang
  const light = clamp(Math.min((NOW_MIN - up + 45) / 90, (down + 45 - NOW_MIN) / 90))
  const morning = NOW_MIN < (up + down) / 2
  const glow = clamp(1 - Math.min(Math.abs(NOW_MIN - up), Math.abs(NOW_MIN - down)) / 60)
  const temp = wx.temp === undefined ? 12 : wx.temp
  let code = wx.code || 0

  // Regen: das Radar weiß es genauer als der Wetterbericht, solange der Stand frisch ist
  const radar = fresh(data) ? life.rain : null
  const wet = !!radar && !!radar.startIso && minsUntil(at(radar.startIso)) <= 0 && !(radar.endIso && minsUntil(at(radar.endIso)) <= 0)
  if (radar && !wet && isRain(code) && code < 95) code = 3
  if (wet && !isRain(code) && !isSnow(code)) code = temp <= 0 ? 73 : 63
  const snowing = isSnow(code)
  const raining = isRain(code)
  const byRadar = wet && radar.level ? { leicht: 0.55, mäßig: 1, stark: 1.6, Starkregen: 2 }[radar.level] : null
  const amount = byRadar || ([51, 53, 56, 61, 71, 80, 85].includes(code) ? 0.6 : [55, 65, 67, 75, 82, 86, 99].includes(code) ? 1.6 : 1)
  const storm = code >= 95
  const fog = code === 45 || code === 48
  const rainSoon = radar && radar.startIso && !wet && minsUntil(at(radar.startIso)) > 0 ? at(radar.startIso) : null

  const m = now.getMonth()
  const season = m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn'
  const snowy = (wx.snow || 0) >= 1 || (snowing && temp <= 1)

  let sky = blend(SKY.night, SKY.day, light)
  sky = blend(sky, morning ? SKY.dawn : SKY.dusk, glow * (raining || fog ? 0.35 : 1))
  // Wolken, Regen, Nebel und Gewitter nehmen dem Himmel die Farbe
  const grey = mix('#171F28', storm ? '#3A3F55' : fog ? '#5A6B75' : '#46596A', light)
  const cover = storm ? 0.8 : raining ? 0.62 : fog ? 0.7 : snowing ? 0.5 : code === 3 ? 0.4 : 0
  sky.top = mix(sky.top, grey, cover)
  sky.bottom = mix(sky.bottom, mix(grey, '#FFFFFF', 0.05), cover)
  if (temp >= 28 && !raining) sky.bottom = mix(sky.bottom, '#B0713C', 0.3 * light)
  sky.hill = snowy ? mix('#33465A', '#5E7686', light) : mix('#15231B', HILLS[season], light * 0.85)
  sky.hillBack = mix(sky.hill, sky.bottom, 0.28)

  const events = (data.events && data.events.today) || []
  return {
    sky,
    light,
    glow,
    morning,
    up,
    down,
    dark: light < 0.5,
    code,
    raining,
    snowing,
    storm,
    fog,
    amount,
    rainSoon,
    temp,
    wind: wx.wind || 0,
    clear: code <= 2,
    season,
    snowy,
    deep: (wx.snow || 0) >= 4,
    hot: temp >= 28,
    frost: temp <= 0,
    special: specialDay(),
    asleep: isAsleep(life.night),
    visit: !!life.visit,
    birthday: events.some((e) => /geburtstag/i.test(e.title)),
    jubilee: life.jubilee || null,
    holiday: events.some((e) => e.leave && /urlaub/i.test(e.title)),
  }
}

/** Mondphase, 0 = Neumond, 0,5 = Vollmond */
const moonPhase = () => frac((now.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 / 29.530588)

function drawMoon(p, x, y, r) {
  const f = moonPhase()
  const side = f < 0.5 ? 1 : -1
  const k = Math.cos(2 * Math.PI * f)
  p.dot(x, y, r * 1.9, '#D6E4F2', 0.07)
  p.dot(x, y, r, '#D6E4F2', 0.12)
  let d = ''
  for (let i = 0; i <= 14; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 14
    d += `${i ? 'L' : 'M'}${(x + side * r * Math.cos(a)).toFixed(2)} ${(y + r * Math.sin(a)).toFixed(2)} `
  }
  for (let i = 14; i >= 0; i--) {
    const a = -Math.PI / 2 + (Math.PI * i) / 14
    d += `L${(x + side * k * r * Math.cos(a)).toFixed(2)} ${(y + r * Math.sin(a)).toFixed(2)} `
  }
  p.fill(d + 'Z', '#F1E9CF')
}

function drawSun(p, x, y, r, sc) {
  const c = mix('#F2CF73', '#F09A55', sc.glow)
  p.dot(x, y, r * 2.6, c, 0.09)
  p.dot(x, y, r * 1.8, c, 0.14)
  // Strahlen drehen sich mit jeder Aktualisierung ein Stück
  const turn = rnd(3) * 0.8
  if (sc.glow < 0.5) {
    for (let i = 0; i < 8; i++) {
      const a = turn + (i * Math.PI) / 4
      const far = r * (i % 2 ? 1.75 : 2)
      p.line(`M${x + Math.cos(a) * r * 1.4} ${y + Math.sin(a) * r * 1.4} L${x + Math.cos(a) * far} ${y + Math.sin(a) * far}`, r * 0.17, c, 0.75)
    }
  }
  p.dot(x, y, r, c)
}

function drawCloud(p, x, y, k, a, c = '#FFFFFF') {
  p.fill(`M${x} ${y} C${x - 14 * k} ${y} ${x - 14 * k} ${y - 16 * k} ${x + 2 * k} ${y - 16 * k} C${x + 6 * k} ${y - 32 * k} ${x + 32 * k} ${y - 32 * k} ${x + 36 * k} ${y - 17 * k} C${x + 54 * k} ${y - 20 * k} ${x + 56 * k} ${y} ${x + 42 * k} ${y} Z`, c, a)
}

/**
 * Himmel; `floor` = bis wohin er sichtbar ist, `orb` = Platz für Sonne oder Mond [x, y, Radius] (weglassen = keine).
 * Bei Sonnenauf- und -untergang steht die Sonne tief über dem Hügel. `edge` = rechts steht Schrift: Blitz und Feuerwerk nur am Rand.
 */
function drawSky(p, W, H, floor, sc, orb, edge = false) {
  const { sky } = sc
  // Verlauf aus ganzen 2-Punkt-Streifen, sonst sieht man Nähte
  for (let y = 0; y < H; y += 2) p.rect(0, y, W, 2, mix(sky.top, sky.bottom, Math.min(1, y / floor)))
  const area = W * floor
  if (sc.dark && sc.clear) {
    const n = Math.round((area / (sc.code ? 2600 : 1700)) * (1 - sc.light))
    // feste Plätze, aber sie funkeln: mal heller, mal schwächer
    for (let i = 1; i <= n; i++) p.dot(((i * 0.618034) % 1) * W, ((i * 0.754878) % 1) * floor * 0.8, i % 3 ? 0.7 : 1.1, '#D6E4F2', 0.35 + 0.6 * rnd(i))
    if (rnd(501) < 0.22) {
      const x = W * (0.35 + 0.5 * rnd(502))
      const y = floor * (0.1 + 0.2 * rnd(503))
      for (let i = 0; i < 6; i++) p.line(`M${x - i * 5} ${y + i * 2.4} L${x - i * 5 - 5} ${y + i * 2.4 + 2.4}`, 1.5 - i * 0.2, '#EAF2FA', 0.9 - i * 0.14)
    }
  }
  if (sc.special === 'silvester') {
    for (let i = 0; i < 4; i++) {
      const x = edge ? W * (i % 2 ? 0.9 + 0.06 * rnd(520 + i) : 0.03 + 0.05 * rnd(520 + i)) : W * (0.12 + 0.78 * rnd(520 + i))
      const y = floor * (edge ? 0.38 + 0.16 * i * rnd(530 + i) : 0.12 + 0.36 * rnd(530 + i))
      const c = ['#F4BE82', '#D58AAE', '#8FB4D8', '#BCD49A', '#F0D794'][Math.floor(rnd(540 + i) * 5)]
      const r = 9 + 13 * rnd(550 + i)
      for (let j = 0; j < 12; j++) {
        const a = (j * Math.PI) / 6
        p.line(`M${x + Math.cos(a) * r * 0.45} ${y + Math.sin(a) * r * 0.45} L${x + Math.cos(a) * r} ${y + Math.sin(a) * r}`, 1.1, c, 0.8)
        p.dot(x + Math.cos(a) * (r + 3), y + Math.sin(a) * (r + 3), 0.9, c)
      }
    }
  }
  if (orb && (sc.clear || sc.code === 80)) {
    const [x, y, r] = orb
    if (sc.light > 0.02 && sc.glow > 0.3) drawSun(p, sc.morning ? W * 0.12 : W * 0.88, floor - 40 + 26 * sc.glow, r * 1.15, sc)
    else if (sc.dark) drawMoon(p, x, y, r)
    else drawSun(p, x, y, r, sc)
  }
  // Schauer bei Tageslicht: Regenbogen
  if ((sc.code === 80 || sc.code === 81) && sc.light > 0.6) {
    const R = Math.min(W * 0.62, floor * 0.95)
    ;['#D9695A', '#F0A066', '#E8C35A', '#66A985', '#6FA3D2', '#9677CC'].forEach((c, k) => {
      let d = ''
      for (let i = 0; i <= 30; i++) {
        const a = Math.PI + (Math.PI * i) / 30
        d += `${i ? 'L' : 'M'}${(W * 0.52 + Math.cos(a) * (R - k * 3)).toFixed(1)} ${(floor + 6 + Math.sin(a) * (R - k * 3)).toFixed(1)} `
      }
      p.line(d, 3, c, edge ? 0.2 : 0.34)
    })
  }
  // Wolken ziehen mit dem Wind weiter
  const clouds = sc.code < 1 ? 0 : sc.code === 1 ? 1 : sc.code === 2 ? 2 : W > 200 ? 5 : 3
  for (let i = 0; i < clouds; i++) {
    const k = 0.55 + 0.5 * same(i + 40)
    const span = W + 110 * k
    const x = ((same(i + 50) * span + (TICK % 5000) * (2 + sc.wind * 0.35) * (0.7 + 0.6 * same(i + 60))) % span) - 60 * k
    drawCloud(p, x, floor * (0.2 + 0.42 * same(i + 70)), k, sc.dark ? 0.09 : sc.raining ? 0.13 : 0.2)
  }
  if (sc.storm) {
    const x = edge ? W * (0.92 + 0.03 * rnd(601)) : W * (0.2 + 0.6 * rnd(601))
    p.rect(0, 0, W, floor, '#DCE6FF', 0.07)
    const y = floor * 0.12
    p.fill(`M${x + 6} ${y} L${x - 8} ${y + 30} L${x} ${y + 30} L${x - 7} ${y + 56} L${x + 13} ${y + 22} L${x + 4} ${y + 22} L${x + 14} ${y} Z`, '#F7E4AA', 0.95)
  }
  // Vögel an hellen Tagen
  if (sc.light > 0.7 && !sc.raining && !sc.snowing && sc.season !== 'winter') {
    const bx = W * (0.25 + 0.55 * rnd(610))
    const by = floor * (0.16 + 0.2 * rnd(611))
    for (let i = 0; i < 3; i++) p.line(`M${bx + i * 11} ${by + (i % 2) * 6} Q${bx + i * 11 + 2.5} ${by + (i % 2) * 6 - 3} ${bx + i * 11 + 4} ${by + (i % 2) * 6} Q${bx + i * 11 + 5.5} ${by + (i % 2) * 6 - 3} ${bx + i * 11 + 8} ${by + (i % 2) * 6}`, 1.1, '#16202C', 0.6)
  }
}

/** Was vor allem anderen fällt oder schwebt; `soft` = schwächer (über Schrift und Fotos) */
function drawFall(p, W, floor, sc, soft = 1) {
  const area = W * floor
  if (sc.raining) {
    const lean = -2 - Math.min(9, sc.wind * 0.22)
    const long = 6 + 4 * sc.amount
    const n = Math.round((area / 1300) * sc.amount * soft)
    for (let i = 1; i <= n; i++) {
      const x = rnd(i) * (W + 12)
      const y = rnd(i + 300) * (floor - long)
      p.line(`M${x} ${y} L${x + lean} ${y + long}`, i % 3 ? 0.8 : 1.2, '#CFE3F5', (i % 3 ? 0.32 : 0.5) * (soft < 1 ? 0.85 : 1))
    }
  }
  if (sc.snowing) {
    const n = Math.round((area / 900) * sc.amount * soft)
    for (let i = 1; i <= n; i++) p.dot(rnd(i) * W, rnd(i + 300) * floor, [0.9, 1.4, 2.1][i % 3], '#FFFFFF', 0.5 + 0.4 * rnd(i + 600))
  }
  if (sc.fog) for (let i = 0; i < 4; i++) p.oval(W * (0.15 + 0.7 * rnd(620 + i)), floor * (0.55 + 0.13 * i), W * 0.42, 9, '#DCE5E8', 0.1 * soft)
  if (soft < 1) return
  // Blätter im Herbst und bei starkem Wind, Glühwürmchen an Sommerabenden
  if (!sc.raining && !sc.snowing && (sc.season === 'autumn' || (sc.wind >= 38 && sc.season !== 'winter')))
    for (let i = 0; i < (sc.wind >= 25 ? 12 : 6); i++) {
      const x = rnd(630 + i) * W
      const y = floor * (0.35 + 0.6 * rnd(650 + i))
      p.fill(`M${x} ${y} Q${x + 3} ${y - 4} ${x + 6} ${y - 1} Q${x + 3} ${y + 2} ${x} ${y} Z`, ['#C4722F', '#D99A3C', '#A8482C'][i % 3], 0.9)
    }
  if (sc.season === 'summer' && sc.dark && !sc.raining)
    for (let i = 0; i < 9; i++) {
      const x = rnd(660 + i) * W
      const y = floor - 6 - 40 * rnd(680 + i)
      p.dot(x, y, 3, '#F0E08A', 0.16)
      p.dot(x, y, 1.1, '#F7EFA8', 0.95)
    }
}

/** Hügel mit kleinen Bäumen; `y` = Oberkante vorn, darunter bis `H` */
function drawHills(p, W, H, y, sc, big = 1) {
  const back = (t) => y - 16 * big - 12 * big * Math.sin(t * 5.2 + 0.4)
  let d = `M0 ${back(0)} `
  for (let i = 1; i <= 24; i++) d += `L${((W * i) / 24).toFixed(1)} ${back(i / 24).toFixed(1)} `
  p.fill(`${d}L${W} ${H} L0 ${H} Z`, sc.sky.hillBack)
  const tree = mix(sc.sky.hillBack, '#000000', 0.22)
  const n = Math.round(W / 34)
  for (let i = 0; i < n; i++) {
    const t = (i + 0.2 + 0.6 * same(i + 5)) / n
    const x = t * W
    const h = (6 + 5 * same(i + 20)) * big
    const g = back(t) + 1.5
    p.fill(`M${x - h * 0.34} ${g} L${x} ${g - h} L${x + h * 0.34} ${g} Z`, tree)
    if (sc.snowy) p.fill(`M${x - h * 0.17} ${g - h * 0.5} L${x} ${g - h} L${x + h * 0.17} ${g - h * 0.5} Z`, '#DDE7EC', sc.dark ? 0.45 : 0.85)
  }
  p.fill(`M0 ${y + 3} Q${W * 0.3} ${y - 14 * big} ${W * 0.62} ${y} Q${W * 0.85} ${y + 7} ${W} ${y - 9 * big} L${W} ${H} L0 ${H} Z`, sc.sky.hill)
}

// ───────── Unser Haus ─────────

const LIT = '#F0D794'
const TV_LIGHT = '#A9C7E6'
const BULBS = ['#F4BE82', '#D9695A', '#F0D794', '#8FC2A0', '#8FB4D8']

/** Symbole in den Fenstern, je 44 × 46; `c` = Farbe, `bg` = Fenster */
const WINDOW_ART = {
  ast(p, c, bg, on) {
    p.line('M9 41 C12 32 18 30 21 24 C24 17 30 16 34 8', 2.6, c)
    p.line('M21 24 C17 22 13 18 14 12', 1.8, c)
    p.line('M25 18 C30 20 34 24 34 30', 1.8, c)
    // die Lichter funkeln: jedes Mal ein paar andere heller
    if (on)
      [[13, 33], [21, 24], [28, 15], [34, 8], [14, 12], [34, 30], [17, 28], [30, 21]].forEach(([x, y], i) => {
        p.dot(x, y, 4.4, '#FFF6D8', 0.25 + 0.6 * rnd(i + 90))
        p.dot(x, y, 2.2, rnd(i + 90) > 0.5 ? '#D9652A' : '#B5521C')
      })
  },
  music(p, c) {
    p.oval(14.5, 31, 5, 4, c)
    p.oval(30.5, 28, 5, 4, c)
    p.line('M18.4 31 L18.4 12', 2.2, c)
    p.line('M34.4 28 L34.4 9', 2.2, c)
    p.fill('M17.3 11 L35.5 7.4 L35.5 13.4 L17.3 17 Z', c)
  },
  tv(p, c, bg, on) {
    p.round(7, 11, 30, 20, 3, c)
    p.round(9.5, 13.5, 25, 15, 1.5, bg)
    if (on) p.round(9.5, 13.5, 25, 15, 1.5, ['#FFFFFF', '#7FA8E0', '#B79BE0', '#8ED0C0'][Math.floor(rnd(110) * 4)], 0.35)
    p.line('M16 35 L28 35', 2.4, c)
  },
  film(p, c, bg, on) {
    WINDOW_ART.tv(p, c, bg, on)
    p.fill('M19 16.5 L27 21 L19 25.5 Z', c)
  },
  playstation(p, c, bg) {
    p.fill('M13 15 C18 13 26 13 31 15 C37 17 40 32 36 34 C32 36 31 28 27 27 L17 27 C13 28 12 36 8 34 C4 32 7 17 13 15 Z', c)
    p.line('M13 20.5 L18 20.5', 1.8, bg)
    p.line('M15.5 18 L15.5 23', 1.8, bg)
    p.dot(28, 18.6, 1.4, bg)
    p.dot(31, 21.6, 1.4, bg)
    p.line('M18.5 15.8 L25.5 15.8', 1.6, '#5C9BE8')
  },
  washer(p, c, bg, on) {
    p.round(10, 7, 24, 32, 4, c)
    p.dot(22, 26, 8.4, bg)
    p.dot(22, 26, 5.4, c)
    // die Trommel dreht sich
    if (on) {
      const a = rnd(120) * 6.28
      p.fill(`M${22 + 5.2 * Math.cos(a)} ${26 + 5.2 * Math.sin(a)} Q22 26 ${22 + 5.2 * Math.cos(a + 2.4)} ${26 + 5.2 * Math.sin(a + 2.4)} Q${22 + 6.6 * Math.cos(a + 1.2)} ${26 + 6.6 * Math.sin(a + 1.2)} ${22 + 5.2 * Math.cos(a)} ${26 + 5.2 * Math.sin(a)} Z`, '#8FB4D8')
    }
    p.line('M14.5 12.5 L20 12.5', 2, bg)
    p.dot(29, 12.5, 1.6, bg)
  },
  timer(p, c, bg) {
    p.dot(22, 24, 13, c)
    p.dot(22, 24, 10, bg)
    const a = rnd(121) * 6.28
    p.line('M22 24 L22 17.5', 2.2, c)
    p.line(`M22 24 L${22 + 6 * Math.cos(a)} ${24 + 6 * Math.sin(a)}`, 2.2, c)
  },
  cook(p, c, bg, on) {
    p.round(10, 23, 24, 15, 4, c)
    p.line('M7 25.5 L37 25.5', 2.8, c)
    if (on) for (const [i, x] of [[0, 16], [1, 22], [2, 28]]) p.line(`M${x} 19 C${x - 4 + 3 * rnd(i + 130)} 16 ${x + 4} 12 ${x + 2 - 4 * rnd(i + 133)} ${7 + 2 * i * rnd(136)}`, 1.8, c)
    else p.line('M19 20 L25 20', 2.4, c)
  },
}

const isWash = (label) => /w(a|ä)sch|trockner/i.test(label)
const PERSON = (color) => (/b$|berry/.test(color) ? '#D58AAE' : '#8FB4D8')

/** Fahnen in den Farben eurer Mannschaft */
const TEAM = {
  de: ['#1B1B1D', '#C8372D', '#E8B93A'],
  bayern: ['#C8372D', '#F1F1EC', '#C8372D'],
  nuernberg: ['#B3262E', '#1B1B1D', '#B3262E'],
  bayreuth: ['#E8C62E', '#1B1B1D', '#E8C62E'],
}

function drawFlag(p, x, y, colors, sc, w = 26, h = 16) {
  // weht mit dem Wind: bei Flaute hängt sie durch
  const lift = clamp(sc.wind / 30, 0.25, 1)
  const wave = (rnd(140) - 0.5) * 5
  p.line(`M${x} ${y + h + 16} L${x} ${y - 2}`, 1.8, '#C9BFAE')
  const drop = (1 - lift) * h * 0.8
  colors.forEach((c, i) => {
    const a = y + (h * i) / colors.length
    const b = y + (h * (i + 1)) / colors.length
    p.fill(`M${x} ${a} C${x + w * 0.35} ${a - 3 + wave} ${x + w * 0.65} ${a + 3 + drop * 0.6} ${x + w} ${a + drop} L${x + w} ${b + drop} C${x + w * 0.65} ${b + 3 + drop * 0.6} ${x + w * 0.35} ${b - 3 + wave} ${x} ${b} Z`, c)
  })
}

function drawBalloon(p, x, y, c, footX, footY, heart = false) {
  p.line(`M${x} ${y + 9} C${x + 3} ${y + 18} ${x - 3} ${y + 26} ${footX} ${footY}`, 0.8, '#E7ECE5', 0.6)
  if (heart) p.fill(`M${x} ${y + 10} C${x - 15} ${y - 1} ${x - 8} ${y - 12} ${x} ${y - 4} C${x + 8} ${y - 12} ${x + 15} ${y - 1} ${x} ${y + 10} Z`, c)
  else {
    p.oval(x, y, 7.4, 9, c)
    p.oval(x - 2.6, y - 3.2, 1.6, 2.6, '#FFFFFF', 0.45)
  }
}

/** Katze zu Besuch, sitzt jedes Mal woanders; nachts leuchten die Augen */
function drawCat(p, x, y, sc) {
  const c = '#C48A52'
  if (sc.asleep) {
    p.oval(x, y - 4, 8, 4.4, c)
    p.dot(x - 6, y - 5.4, 3.4, c)
    p.fill(`M${x - 9} ${y - 7} L${x - 8.4} ${y - 11} L${x - 6} ${y - 8.6} Z`, c)
    return
  }
  p.line(`M${x + 4} ${y - 1.5} C${x + 11} ${y - 1} ${x + 11} ${y - 8 - 4 * rnd(150)} ${x + 8} ${y - 10}`, 2, c)
  p.fill(`M${x - 4.6} ${y} C${x - 5.4} ${y - 8} ${x - 2} ${y - 11} ${x} ${y - 11} C${x + 3} ${y - 11} ${x + 6} ${y - 7} ${x + 5.4} ${y} Z`, c)
  p.dot(x - 0.6, y - 13, 4.3, c)
  p.fill(`M${x - 4.6} ${y - 14.4} L${x - 4.4} ${y - 19.4} L${x - 1} ${y - 16.8} Z M${x + 0.2} ${y - 16.8} L${x + 3.2} ${y - 19.4} L${x + 3.6} ${y - 14.4} Z`, c)
  for (const dx of [-2.2, 1]) p.dot(x + dx, y - 13.4, sc.dark ? 0.95 : 0.7, sc.dark ? '#F7EFA8' : '#1B1B1D')
}

/** Haus in eigenen Koordinaten: 212 breit (54–266), Boden bei y = 274, Kamin bis y = 60; `small` ohne Kleinkram */
function drawHouse(p, data, timers, sc, tiny = false) {
  const { sky } = sc
  const home = data.home
  const cooking = home && home.cooking
  const games = liveGames(data)
  const drives = (home && home.drives) || []
  // Rauch: dick beim Kochen, dünn, wenn geheizt wird; der Wind nimmt ihn mit
  if (cooking || sc.temp <= 8) {
    const n = cooking ? 5 : 3
    for (let i = 0; i < n; i++) p.dot(217 + i * (2 + sc.wind * 0.45) + 5 * (rnd(i + 160) - 0.5), 66 - i * 11, (cooking ? 5 : 3.4) + i * 1.7, '#E7ECE5', (cooking ? 0.42 : 0.24) * (1 - i / (n + 1)))
  }
  p.rect(206, 78, 18, 40, mix('#5A3326', '#2A1C1A', sc.dark ? 0.35 : 0))
  p.rect(203, 74, 24, 7, mix('#6B3E2E', '#2A1C1A', sc.dark ? 0.35 : 0))
  if (sc.snowy) p.round(202, 71, 26, 5, 2.5, '#F3F5F0')
  p.rect(70, 126, 180, 148, sky.wall)
  // abends scheint warmes Licht aus dem Haus auf die Wand
  p.fill('M50 132 L160 62 L270 132 Z', mix('#7A3F28', '#3B231D', sc.dark ? 0.4 : 0))
  if (!tiny) for (let i = 1; i < 5; i++) p.line(`M${160 - i * 20} ${64 + i * 13} L${160 + i * 20} ${64 + i * 13}`, 1, '#2A1714', 0.22)
  if (sc.snowy) p.fill('M50 132 L160 62 L270 132 L246 126 L222 117 L190 100 L160 82 L128 99 L98 118 L74 126 Z', '#F3F5F0', sc.dark ? 0.82 : 1)
  if (sc.frost && !tiny) for (let i = 0; i < 13; i++) p.fill(`M${60 + i * 16} 132 L${64 + i * 16} 132 L${62 + i * 16} ${138 + 7 * same(i + 11)} Z`, '#DCEBF5', 0.9)

  const timer = timers[0]
  const tv = home && home.tv
  const slots = [
    [84, 142, 'ast', home && home.ast, LIT],
    [138, 142, 'music', home && home.music, LIT],
    [192, 142, tv ? tv.kind : 'tv', tv, TV_LIGHT],
    [84, 208, timer && !isWash(timer.label) ? 'timer' : 'washer', timer, LIT],
    [192, 208, 'cook', cooking, LIT],
  ]
  // Dachfenster: leuchtet, sobald irgendwas läuft; schläft das Haus, steigt ein „Zz“ auf
  const any = slots.some((s) => s[3])
  if (any && sc.dark) p.dot(160, 107, 17, LIT, 0.16)
  p.dot(160, 107, 11, any ? LIT : sky.off)
  if (sc.asleep && !any && !tiny) {
    const z = (x, y, k) => p.line(`M${x} ${y} L${x + 7 * k} ${y} L${x} ${y + 8 * k} L${x + 7 * k} ${y + 8 * k}`, 1.7 * k, '#D6E4F2', 0.9)
    z(170, 86, 0.8)
    z(181, 68 + 3 * rnd(170), 1.05)
    z(194, 44 + 4 * rnd(171), 1.35)
  }
  for (const [x, y, art, on, light] of slots) {
    const flicker = light === TV_LIGHT ? 0.1 + 0.2 * rnd(172) : 0.16
    const bg = on ? light : sky.off
    if (on) {
      p.round(x - 5, y - 5, 54, 56, 9, light, flicker)
      if (sc.dark) p.round(x - 10, y - 10, 64, 66, 13, light, 0.07)
      // Lichtschein auf dem Boden
      if (sc.dark && y > 200) p.fill(`M${x} 274 L${x + 44} 274 L${x + 58} 282 L${x - 14} 282 Z`, light, 0.3)
    }
    p.round(x, y, 44, 46, 5, bg)
    WINDOW_ART[art](p.at(x, y), on ? (light === TV_LIGHT ? '#1C3247' : '#5A3F0A') : mix(sky.off, '#FFFFFF', 0.2), bg, !!on)
    // Regen auf den Scheiben, Schnee auf den Simsen
    if (sc.raining && !on && !tiny) for (let i = 0; i < 3; i++) p.line(`M${x + 8 + i * 13} ${y + 8 + 20 * rnd(i + x)} L${x + 8 + i * 13} ${y + 14 + 20 * rnd(i + x)}`, 1, '#CFE3F5', 0.4)
    p.rect(x - 2, y + 46, 48, 3, sc.snowy ? '#F3F5F0' : mix(sky.wall, '#000000', 0.25))
  }

  // Tür: bei Besuch steht sie offen; die Lampe brennt abends, bis das Haus schläft, und immer, wenn jemand heimkommt
  if (sc.visit) {
    p.fill('M144 274 L144 224 C144 206 176 206 176 224 L176 274 Z', LIT)
    p.fill('M144 274 L144 224 C144 214 150 210 156 211 L156 279 Z', '#A84E1C')
    p.fill('M156 274 L176 274 L190 284 L150 284 Z', LIT, 0.4)
  } else {
    p.fill('M144 274 L144 224 C144 206 176 206 176 224 L176 274 Z', '#A84E1C')
    p.dot(169, 247, 2.2, '#F7E4AA')
  }
  if (sc.dark && (!sc.asleep || drives.length)) {
    p.dot(183, 224, 15, LIT, 0.15)
    p.dot(183, 224, 8, LIT, 0.22)
    p.dot(183, 224, 3, '#FFF6D8')
  } else p.dot(183, 224, 2.4, '#D9D2C2')
  if (tiny) return

  if (home && home.music)
    for (let i = 0; i < 3; i++) {
      // Noten steigen aus dem Fenster
      const x = 132 - i * 13 + 8 * rnd(i + 180)
      const y = 122 - i * 24 + 8 * rnd(i + 184)
      p.oval(x, y, 3.8, 3, LIT, 0.95 - i * 0.2)
      p.line(`M${x + 3} ${y} L${x + 3} ${y - 13} Q${x + 8} ${y - 11} ${x + 8} ${y - 6}`, 1.5, LIT, 0.95 - i * 0.2)
    }
  if (timer && isWash(timer.label))
    for (let i = 0; i < 6; i++) {
      const x = 78 - 22 * rnd(i + 190)
      const y = 246 - 44 * rnd(i + 197)
      const r = 2 + 3 * rnd(i + 204)
      p.dot(x, y, r, '#CFE3F5', 0.35)
      p.dot(x - r * 0.3, y - r * 0.3, r * 0.3, '#FFFFFF', 0.9)
    }

  // Schmuck: Lichterkette im Advent, Wimpel oder Lampions bei Besuch und Festen
  const rope = (fn) => {
    for (let i = 0; i <= 16; i++) {
      const t = i / 16
      const x = 54 + 212 * t
      fn(x, 133 + 5 * Math.sin(t * Math.PI * 4) ** 2, i)
    }
  }
  if (sc.special === 'advent' || sc.special === 'weihnachten')
    rope((x, y, i) => {
      const lit = rnd(i + 210) > 0.25
      if (lit && sc.dark) p.dot(x, y, 5, BULBS[i % 5], 0.28)
      p.dot(x, y, 2.2, BULBS[i % 5], lit ? 1 : 0.45)
    })
  else if (sc.visit || sc.birthday || sc.jubilee || sc.special === 'silvester') rope((x, y, i) => p.fill(`M${x - 5} ${y - 1} L${x + 5} ${y - 1} L${x} ${y + 9} Z`, BULBS[i % 5]))
  if (sc.birthday || sc.jubilee) {
    const colors = sc.jubilee ? ['#D9695A', '#D58AAE', '#D9695A'] : ['#F4BE82', '#8FB4D8', '#D58AAE']
    ;[[70, 74], [88, 58], [56, 92]].forEach(([x, y], i) => drawBalloon(p, x + 5 * (rnd(i + 230) - 0.5), y, colors[i], 74, 130, !!sc.jubilee))
  }

  // Sport: Fahne eurer Mannschaft, solange gespielt wird und nach einem Sieg
  const game = games.find((g) => g.team) || doneGames(data).find((g) => g.result === 'won')
  if (game) {
    drawFlag(p, 262, 146, TEAM[game.team] || TEAM.de, sc)
    if (game.state === 'done') confetti(p, 40, 40, 240, 150, 26)
  }
  if (games.some((g) => g.kind === 'darts')) {
    // Scheibe über der Tür, ein Pfeil steckt jedes Mal woanders
    p.dot(160, 193, 12, '#1B1B1D')
    p.dot(160, 193, 10, '#E9DFC6')
    p.dot(160, 193, 7.4, '#3E7F55')
    p.dot(160, 193, 5.4, '#E9DFC6')
    p.dot(160, 193, 2, '#C8372D')
    const x = 154 + 11 * rnd(240)
    const y = 187 + 11 * rnd(241)
    p.line(`M${x} ${y} L${x + 9} ${y - 5}`, 1.6, '#F4BE82')
  }

  if (!sc.raining && !sc.storm) {
    const seats = sc.asleep ? [[128, 274], [216, 206]] : [[108, 96], [160, 62], [216, 207], [106, 207], [130, 274], [206, 140]]
    const [x, y] = seats[Math.floor(rnd(250) * seats.length)]
    drawCat(p, x, y, sc)
  }
}

function confetti(p, x, y, w, h, n) {
  for (let i = 0; i < n; i++) {
    const a = x + w * rnd(i + 260)
    const b = y + h * rnd(i + 290)
    p.fill(`M${a} ${b} L${a + 4} ${b + 1.5} L${a + 3} ${b + 5} L${a - 1} ${b + 3.5} Z`, BULBS[i % 5])
  }
}

// ───────── Garten: kleine Sachen vor dem Haus ─────────
// Jedes Ding steht mit den Füßen auf y = 0 und ist `w` breit. Reihenfolge = was wichtiger ist, bekommt zuerst Platz.

const THINGS = {
  xmasTree: [30, (p, sc) => {
    p.rect(12.5, -7, 5, 7, '#5A3A28')
    for (const [y, r] of [[-6, 15], [-18, 12], [-30, 8.5]]) p.fill(`M${15 - r} ${y} L15 ${y - 20} L${15 + r} ${y} Z`, sc.dark ? '#28553D' : '#2F6B4A')
    if (sc.snowy) for (const [y, r] of [[-20, 5], [-32, 4], [-43, 3.4]]) p.fill(`M${15 - r} ${y} L15 ${y - 7} L${15 + r} ${y} Z`, '#F3F5F0')
    ;[[7, -9], [15, -11], [23, -9], [10, -20], [19, -22], [12, -32], [17, -36]].forEach(([x, y], i) => {
      const on = rnd(i + 310) > 0.3
      if (on && sc.dark) p.dot(x, y, 3.8, BULBS[i % 5], 0.3)
      p.dot(x, y, 1.6, BULBS[i % 5], on ? 1 : 0.5)
    })
    p.dot(15, -51, sc.dark ? 5 : 3.5, '#F7E4AA', 0.3)
    p.fill('M15 -56 L16.6 -52.4 L20 -52 L17.4 -49.6 L18.2 -46 L15 -48 L11.8 -46 L12.6 -49.6 L10 -52 L13.4 -52.4 Z', '#F2CF73')
    if (sc.special === 'weihnachten') {
      p.rect(1, -8, 9, 8, '#C8372D')
      p.rect(4.6, -8, 1.8, 8, '#F7E4AA')
      p.rect(21, -6, 8, 6, '#8FB4D8')
      p.rect(24, -6, 1.8, 6, '#F1F1EC')
    }
  }],
  snowman: [20, (p) => {
    p.dot(10, -7, 8, '#F3F5F0')
    p.dot(10, -18, 5.8, '#F3F5F0')
    p.dot(10, -26.5, 4.2, '#F3F5F0')
    p.rect(5.8, -31.5, 8.4, 1.6, '#1B1B1D')
    p.rect(7.4, -36, 5.2, 5, '#1B1B1D')
    p.fill('M10.4 -26.6 L16 -25.4 L10.4 -25 Z', '#E88A3C')
    p.dot(8.6, -27.6, 0.7, '#1B1B1D')
    p.dot(11.6, -27.6, 0.7, '#1B1B1D')
    p.line('M5.6 -22 Q10 -20 14.4 -22', 1.8, '#C8372D')
  }],
  bin: [15, (p) => {
    p.fill('M2 -18 L13 -18 L12 -1 L3 -1 Z', '#2B3034')
    p.round(0.5, -21, 14, 3.6, 1.4, '#3C4348')
    p.dot(4, -1.6, 1.8, '#0A0F0D')
    p.dot(11, -1.6, 1.8, '#0A0F0D')
    p.line('M7.5 -14 L7.5 -8', 1.4, '#F4BE82')
    p.dot(7.5, -5.4, 0.9, '#F4BE82')
  }],
  bags: [18, (p) => {
    // Einkauf steht noch vor der Tür, bis er abgeglichen ist
    p.fill('M1 -12 L10 -12 L11 0 L0 0 Z', '#C99A63')
    p.line('M3.4 -12 Q5.5 -17 7.6 -12', 1.1, '#8A6238')
    p.dot(4, -13, 2.2, '#C8372D')
    p.line('M7.4 -12 L9.4 -19', 1.8, '#D9B26E')
    p.fill('M11 -9 L18 -9 L18.6 0 L10.6 0 Z', '#7FA56B')
    p.dot(14.6, -10, 2, '#E8C35A')
  }],
  fresh: [16, (p) => {
    // muss bald weg: Obstkiste mit Ausrufezeichen
    p.dot(4, -8.6, 3.2, '#C8372D')
    p.dot(9, -9.2, 3.2, '#D99A3C')
    p.dot(13, -8.4, 2.8, '#7FA56B')
    p.rect(0, -7, 16, 7, '#9A6B3F')
    p.rect(0, -4.4, 16, 1, '#6E4A2A')
    p.dot(8, -20, 5, '#ECD18A')
    p.line('M8 -22.6 L8 -19.6', 1.5, '#383017')
    p.dot(8, -17.4, 0.9, '#383017')
  }],
  plant: [16, (p) => {
    // Gießen ist dran: die Blume lässt den Kopf hängen
    p.fill('M4 -7 L14 -7 L12.6 0 L5.4 0 Z', '#A8552F')
    p.line('M9 -7 C9 -16 7 -19 3 -17', 1.5, '#8A8A4A')
    p.dot(2.4, -14.6, 2.8, '#B98A5A')
    p.line('M9 -10 Q13 -12 14 -8.5', 1.4, '#8A8A4A')
  }],
  flowers: [18, (p, sc) => {
    for (const [i, x] of [[0, 3], [1, 9], [2, 15]]) {
      const h = 8 + 4 * same(i + 320)
      p.line(`M${x} 0 Q${x + 1} ${-h / 2} ${x} ${-h}`, 1.1, '#4C8A55')
      for (let k = 0; k < 5; k++) p.dot(x + 2.1 * Math.cos(k * 1.257), -h + 2.1 * Math.sin(k * 1.257), 1.5, ['#D58AAE', '#F0D794', '#BBA2E8'][(i + (sc.season === 'spring' ? 0 : 1)) % 3])
      p.dot(x, -h, 1.2, '#F7E4AA')
    }
  }],
  laundry: [30, (p, sc) => {
    const sway = 2 * (rnd(330) - 0.5) + Math.min(4, sc.wind * 0.12)
    p.line('M1 0 L1 -24', 1.6, '#8A6B4C')
    p.line('M29 0 L29 -24', 1.6, '#8A6B4C')
    p.line('M1 -23 Q15 -20 29 -23', 0.8, '#E7ECE5')
    ;[['#F1F1EC', 4], ['#8FB4D8', 12], ['#D58AAE', 20]].forEach(([c, x]) => p.fill(`M${x} -21.6 L${x + 6.4} -21.4 L${x + 6 + sway} -10 L${x + 0.4 + sway} -10 Z`, c))
  }],
  mailbox: [12, (p, sc, data) => {
    const todos = data.todos || {}
    const urgent = (todos.items || []).some((t) => t.urgent)
    p.rect(5, -13, 2, 13, '#6E5A44')
    p.round(0.5, -21, 11, 8.6, 3, '#4F7EA8')
    p.line('M3 -17 L8 -17', 1, '#16202C')
    // Fähnchen oben = es ist Post (Todos) da, rot = etwas Dringendes, unten = alles erledigt
    if (todos.count) {
      p.line('M11 -16 L11 -27', 1.3, '#C9BFAE')
      p.fill('M11 -27 L17 -25 L11 -22.6 Z', urgent ? '#E0503C' : '#F4BE82')
    } else p.line('M11 -16 L15.5 -16', 1.6, '#BCD49A')
  }],
  goal: [32, (p) => {
    p.line('M2 0 L2 -19 L30 -19 L30 0', 1.8, '#F1F1EC')
    for (let i = 1; i < 6; i++) p.line(`M${2 + i * 4.7} -18 L${2 + i * 4.7} -1`, 0.4, '#F1F1EC', 0.5)
    for (let i = 1; i < 4; i++) p.line(`M3 ${-i * 4.8} L29 ${-i * 4.8}`, 0.4, '#F1F1EC', 0.5)
    const x = 7 + 18 * rnd(340)
    const y = -4 - 11 * rnd(341)
    p.dot(x, y, 3.2, '#FFFFFF')
    p.dot(x, y, 1.1, '#1B1B1D')
  }],
  iceGoal: [26, (p) => {
    p.line('M3 0 L3 -14 L23 -14 L23 0', 1.8, '#C8443A')
    for (let i = 1; i < 5; i++) p.line(`M${3 + i * 4} -13 L${3 + i * 4} -1`, 0.4, '#F1F1EC', 0.5)
    for (let i = 1; i < 3; i++) p.line(`M4 ${-i * 4.6} L22 ${-i * 4.6}`, 0.4, '#F1F1EC', 0.5)
    p.round(7 + 9 * rnd(340), -2.4, 5, 2.2, 0.9, '#1B1B1D')
  }],
  hoop: [22, (p) => {
    p.line('M18 0 L18 -30', 2, '#8A9298')
    p.round(9, -42, 13, 13, 1.4, '#E9EDEA')
    p.line('M4 -31.5 L12 -31.5', 1.8, '#E0703C')
    p.line('M5 -31 L6.4 -25 L10 -25 L11.4 -31', 0.8, '#F1F1EC')
    // der Ball fliegt, liegt im Korb oder springt
    const t = rnd(350)
    const [x, y] = t < 0.34 ? [3, -4] : t < 0.67 ? [0, -38] : [8, -35]
    p.dot(x, y, 3.8, '#D9742E')
    p.line(`M${x - 3.6} ${y} L${x + 3.6} ${y}`, 0.6, '#5A2A12')
    p.line(`M${x} ${y - 3.6} L${x} ${y + 3.6}`, 0.6, '#5A2A12')
  }],
  chair: [28, (p, sc) => {
    // Urlaub: Liegestuhl mit Schirm, bei Schnee ein Schlitten
    if (sc.snowy) {
      p.line('M2 -1 L22 -1 Q27 -1 26 -6', 1.6, '#C9BFAE')
      p.rect(4, -7, 18, 2.4, '#A8552F')
      p.line('M8 -5 L8 -1 M18 -5 L18 -1', 1.3, '#6E4A2A')
      return
    }
    p.line('M21 0 L21 -30', 1.4, '#C9BFAE')
    p.fill('M8 -27 C11 -37 31 -37 34 -27 Z', '#E8C35A')
    p.fill('M16 -27 C17 -35 25 -35 26 -27 Z', '#F1F1EC')
    p.line('M1 -1 L15 -7 L19 -16', 2.2, '#8FB4D8')
    p.line('M4 0 L10 -5 M15 0 L12 -6', 1.3, '#8A6B4C')
  }],
  pool: [30, (p) => {
    p.fill('M2 -9 L28 -9 L26.6 0 L3.4 0 Z', '#D58AAE')
    p.oval(15, -9, 13, 3.4, '#8FD0E0')
    const x = 5 + 5 * rnd(360)
    p.line(`M${x} -8.6 Q${x + 2} -10 ${x + 4} -8.6`, 0.9, '#FFFFFF')
    p.dot(20, -11.4, 2.6, '#F2CF73')
    p.dot(21.6, -14, 1.6, '#F2CF73')
  }],
  pumpkin: [18, (p, sc) => {
    if (sc.dark) p.dot(9, -7, 13, '#F0A066', 0.2)
    for (const x of [5, 13, 9]) p.oval(x, -6.6, 4.8, 6.6, '#D9742E')
    p.line('M9 -13 L10.4 -16', 1.8, '#5E7A3C')
    const c = sc.dark ? '#F7E4AA' : '#3A1E10'
    p.fill('M4.6 -8 L6.4 -11 L8 -8 Z M10 -8 L11.6 -11 L13.4 -8 Z M4 -5 L14 -5 L11.6 -2.4 L10 -3.8 L8.2 -2.4 L6.4 -3.8 Z', c)
  }],
  eggs: [22, (p) => {
    for (let i = 0; i < 9; i++) p.line(`M${i * 2.7} 0 L${i * 2.7 + (i % 2 ? 1 : -1)} -5`, 1, '#5E9A5E')
    ;[['#D58AAE', 4], ['#8FB4D8', 11], ['#F0D794', 18]].forEach(([c, x]) => p.oval(x, -4.6, 2.8, 3.8, c))
    p.line('M8.6 -5 L13.4 -5', 0.9, '#FFFFFF')
  }],
  lantern: [14, (p) => {
    p.line('M1 0 L6 -26 L10 -27', 1.3, '#8A6B4C')
    p.dot(10, -18, 12, '#F0A066', 0.22)
    p.dot(10, -18, 6, '#F0A066')
    p.fill('M8 -21 L10 -24 L11 -21 L14 -20 L11.6 -18 L12.4 -15 L10 -16.6 L7.6 -15 L8.4 -18 L6 -20 Z', '#F7E4AA')
  }],
  stop: [10, (p) => {
    p.line('M5 0 L5 -27', 1.6, '#C9BFAE')
    p.dot(5, -29, 5.2, '#2F6B4A')
    p.dot(5, -29, 3.9, '#E8C35A')
    p.line('M3.6 -31 L3.6 -27 M6.4 -31 L6.4 -27 M3.6 -29 L6.4 -29', 0.9, '#2F6B4A')
  }],
  umbrella: [16, (p) => {
    // gleich regnet es
    p.line('M8 0 L8 -19', 1.2, '#C9BFAE')
    p.fill('M0 -16 C1 -27 15 -27 16 -16 Q13.4 -18.4 10.8 -16 Q8 -18.4 5.2 -16 Q2.6 -18.4 0 -16 Z', '#8FB4D8')
  }],
}

const soonTripOf = (data) => {
  const t = data.trip
  return t && t.leaveAt && minsUntil(at(t.leaveAt)) < 60 && minsUntil(at(t.dep)) > -1 ? t : null
}

/** Was gerade im Garten steht, das Wichtigste zuerst */
function gardenOf(data, sc) {
  const life = data.life || {}
  const chores = (data.todos && data.todos.icons) || []
  const games = liveGames(data)
  const out = []
  if (chores.includes('Trash2') || chores.includes('Recycle')) out.push('bin')
  if (games.some((g) => g.kind === 'football' || g.kind === 'handball')) out.push('goal')
  if (games.some((g) => g.kind === 'icehockey')) out.push('iceGoal')
  if (games.some((g) => g.kind === 'basketball')) out.push('hoop')
  if (life.bought) out.push('bags')
  if ((life.fresh || []).length) out.push('fresh')
  if (sc.special === 'advent' || sc.special === 'weihnachten') out.push('xmasTree')
  if (sc.special === 'halloween') out.push('pumpkin')
  if (sc.special === 'ostern') out.push('eggs')
  if (sc.special === 'laterne') out.push('lantern')
  if (chores.includes('Sprout') || chores.includes('Droplets')) out.push('plant')
  if (sc.rainSoon && minsUntil(sc.rainSoon) <= 45) out.push('umbrella')
  if (data.todos) out.push('mailbox')
  if (chores.includes('Shirt') || chores.includes('WashingMachine')) out.push('laundry')
  if (sc.hot && !sc.dark) out.push('pool')
  if (sc.holiday && !sc.dark && !sc.raining) out.push('chair')
  if (sc.deep) out.push('snowman')
  if ((sc.season === 'spring' || sc.season === 'summer') && !sc.snowy) out.push('flowers')
  return out
}

/** Verteilt die Sachen auf freie Streifen [von, bis] am Boden, von der Hauswand nach außen */
function drawGarden(p, data, sc, floor, strips, k) {
  const free = strips.map(([from, to]) => ({ from, to }))
  for (const name of gardenOf(data, sc)) {
    const [w, draw] = THINGS[name]
    const room = free.filter((s) => Math.abs(s.to - s.from) >= w * k + 2).sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))[0]
    if (!room) continue
    const right = room.to > room.from
    const x = right ? room.from + 2 : room.from - 2 - w * k
    draw(p.at(x, floor, k), sc, data)
    room.from = right ? x + w * k + 3 : x - 3
  }
}

/** Auto auf dem Weg nach Hause: je weiter, desto näher am Haus; abends mit Scheinwerfern */
function drawCar(p, drive, dark) {
  const c = PERSON(drive.color)
  if (dark) p.fill('M34 8 L66 2 L66 15 L34 11 Z', '#F7E4AA', 0.28)
  p.fill('M0 14 L0 9 C0 6 3 5 7 5 L12 0 L23 0 L29 5 C34 6 35 7 35 10 L35 14 Z', c)
  p.fill('M10 5 L13.4 1.6 L17 1.6 L17 5 Z M18.6 5 L18.6 1.6 L22.2 1.6 L26 5 Z', '#16202C', 0.7)
  p.dot(8, 14, 3.4, '#0A0F0D')
  p.dot(27, 14, 3.4, '#0A0F0D')
  p.dot(34, 9, 1.5, '#F7E4AA')
  p.dot(0.8, 9, 1.2, '#E0503C')
}

/** Bus oder Bahn, 46 breit, Räder auf y = 0; nachts leuchten die Fenster */
function drawBus(p, product, dark) {
  const rail = /bahn|tram|zug|regional/i.test(product || '')
  const c = rail ? '#C8372D' : '#B5443A'
  if (dark) p.fill('M0 -12 L-26 -17 L-26 -2 L0 -6 Z', '#F7E4AA', 0.25)
  p.round(0, -18, 46, 15.5, rail ? 5 : 3, c)
  for (let i = 0; i < 5; i++) p.round(4 + i * 8.2, -15, 6.4, 6, 1.2, dark ? LIT : '#CFE3F5', 0.95)
  p.rect(0, -7, 46, 1.4, '#F1F1EC', 0.8)
  for (const x of [10, 36]) p.dot(x, -3, 3, '#0A0F0D')
  p.dot(1.4, -5, 1.2, '#F7E4AA')
}

/** Fortschritt jetzt (die Daten können ein paar Minuten alt sein) */
function driveProgress(d) {
  const from = Date.parse(d.checkedAt)
  const to = Date.parse(d.etaIso)
  const share = to > from ? Math.min(1, Math.max(0, (now.getTime() - from) / (to - from))) : 1
  return Math.min(1, d.progress + (1 - d.progress) * share)
}

/** Was läuft, das Wichtigste zuerst */
function homeRows(data, timers) {
  const h = data.home
  if (!h) return [{ sym: 'wifi.slash', label: large ? 'Stand gerade nicht bekannt' : 'Kein Stand', color: C.muted }]
  const rows = []
  for (const d of h.drives) {
    rows.push({ sym: 'car.fill', label: large ? (d.name === data.name ? `Du bist um ${d.eta} da` : `${d.name} kommt um ${d.eta}`) : `${d.name} ${d.eta}`, color: view ? new Color(PERSON(d.color)) : dyn(/b$|berry/.test(d.color) ? '#8C3B62' : '#2F5D86', PERSON(d.color)), late: d.delayMin >= 3 ? `+${d.delayMin}` : null })
  }
  for (const t of timers) rows.push({ sym: isWash(t.label) ? 'washer' : 'timer', label: t.label, until: at(t.endIso), end: t.end, color: C.accent })
  if (h.cooking) rows.push({ sym: 'fork.knife', label: h.cooking.title, color: C.accent })
  if (h.tv) rows.push({ sym: { playstation: 'gamecontroller.fill', film: 'film', tv: 'tv.fill' }[h.tv.kind], label: h.tv.kind === 'film' ? h.tv.title : `${h.tv.title} läuft`, color: C.me })
  if (h.music) rows.push({ sym: 'music.note', label: `${h.music.title} · ${h.music.speaker}`, color: C.accent })
  if (h.ast) rows.push({ sym: 'leaf.fill', label: 'Der Ast leuchtet', color: C.ok })
  return rows
}

/** Was sonst noch zählt: Feste, Regen, Lebensmittel, Einkauf, „Mal wieder“ */
function lifeRows(data, sc) {
  const life = data.life || {}
  const rows = []
  if (sc.jubilee) rows.push({ sym: 'heart.fill', label: sc.jubilee, color: C.late })
  if (sc.birthday) rows.push({ sym: 'gift.fill', label: data.events.today.find((e) => /geburtstag/i.test(e.title)).title, color: C.accent })
  if (sc.rainSoon) rows.push({ sym: 'umbrella.fill', label: `Regen ab ${clock(sc.rainSoon)}`, color: C.me })
  for (const f of (life.fresh || []).slice(0, 1)) rows.push({ sym: 'exclamationmark.circle.fill', label: f.left < 0 ? `${f.label} ist drüber` : f.left === 0 ? `${f.label} heute noch essen` : `${f.label} muss bald weg`, color: C.warn })
  if (life.done && data.todos && !data.todos.count && view === 'haus') rows.push({ sym: 'checkmark.circle.fill', label: 'Alles erledigt für heute', color: C.ok })
  if (life.bought) rows.push({ sym: 'bag.fill', label: large ? `Einkauf abgleichen · ${life.bought} ${life.bought === 1 ? 'Sache' : 'Sachen'}` : 'Einkauf abgleichen', color: C.accent })
  if ((life.habits || []).length) rows.push({ sym: 'arrow.clockwise', label: `Mal wieder ${life.habits[0]}`, color: C.muted })
  return rows
}

/** Überschrift über dem Haus: sagt, was für ein Tag ist */
function greeting(sc) {
  if (sc.special === 'silvester') return now.getMonth() ? 'Guten Rutsch' : 'Gutes neues Jahr'
  if (sc.special === 'weihnachten') return 'Frohe Weihnachten'
  if (sc.special === 'ostern') return 'Frohe Ostern'
  if (sc.jubilee) return 'Euer Tag'
  if (sc.birthday) return 'Heute Geburtstag'
  if (sc.visit) return 'Besuch ist da'
  if (sc.asleep) return 'Gute Nacht'
  if (now.getHours() >= 5 && now.getHours() < 9) return 'Guten Morgen'
  return 'Zuhause'
}

/** Spiel in der Liste unter dem Haus */
const gameLine = (g, data) => ({
  sym: GAME_ICON[g.kind],
  label: g.state === 'next' ? `${g.time} ${g.title}` : scoreLine(g),
  color: g.state === 'live' ? C.accent : C.muted,
  note: g.state === 'live' && large ? `Stand ${asOf(data)}` : null,
})

function homeRow(parent, r) {
  const row = hstack(parent, 7)
  symbol(row, r.sym, 13, r.color)
  const label = text(row, r.label, F.body, C.ink)
  if (label && !large) label.minimumScaleFactor = 0.7
  // im kleinen Widget reicht die Ankunftszeit, sie enthält die Verspätung schon
  if (r.late && !small) text(row, r.late, F.time, C.late)
  if (r.note) {
    row.addSpacer()
    text(row, r.note, F.tiny, C.muted)
  }
  // Countdown nur im großen Widget, sonst ist es zu eng
  if (r.until && !large) text(row, r.end, F.time, C.accent)
  if (r.until && large) {
    row.addSpacer()
    const d = row.addDate(r.until)
    d.applyTimerStyle()
    d.font = F.time
    d.textColor = C.accent
    d.lineLimit = 1
    d.rightAlignText()
  }
}

function houseWidget(w, data, stale) {
  const size = widgetSize()
  const { width: W, height: H } = size
  const wx = data.weather
  const sc = sceneOf(data)
  const timers = (data.timers || []).filter((t) => minsUntil(at(t.endIso)) > 0)
  const rows = homeRows(data, timers)

  // Boden und Haus: groß = Mitte, mittel = links, klein = ganze Fläche
  const ground = large ? 78 : small ? 34 : 20
  const s = large ? W / 330 : (H - ground - 8) / 218
  const floor = H - ground
  const ox = large ? (W - 320 * s) / 2 : small ? W / 2 - 160 * s : 18 - 50 * s
  const { ctx, k: px } = canvas(size)
  const p = pen(ctx, px)
  drawSky(p, W, H, floor, sc, large ? [W - 40, 40, 15] : [22, 24, 8], !large && !small)
  drawHills(p, W, H, floor - 10, sc, large ? 1.4 : 1)
  const house = p.at(ox, floor - 274 * s, s)
  drawHouse(house, data, timers, sc)
  p.rect(0, floor, W, ground, '#0E1412')
  if (sc.snowy) p.rect(0, floor - 1, W, 3, sc.dark ? '#C3CFD8' : '#F3F5F0')
  // nasser Boden spiegelt
  if (sc.raining) for (let i = 0; i < 5; i++) p.oval(W * rnd(i + 400), floor + 1, 9 + 8 * rnd(i + 410), 1.6, '#8FB4D8', 0.4)

  const drives = (data.home && data.home.drives) || []
  const trip = soonTripOf(data)
  // links vom Haus ist wenig Platz: Das Auto kommt aus dem Bild gefahren und hält neben der Wand
  const k = large ? 1 : 0.62
  const left = ox + 66 * s
  const right = ox + 254 * s
  const edge = large ? W - 4 : small ? W - 2 : ox + 270 * s + 10
  const strips = []
  if (!drives[0]) strips.push([left, 3])
  if (trip) THINGS.stop[1](p.at(right + 3, floor, k), sc)
  else if (!(drives[1] && large)) strips.push([right, edge])
  drawGarden(p, data, sc, floor, strips, k)
  if (drives[0]) drawCar(p.at(-20 * k + (left + 2 * k - 17 * k) * driveProgress(drives[0]), floor - 16 * k, k), drives[0], sc.dark)
  if (drives[1] && large && !trip) drawCar(p.at(W - 14 - (W - 14 - right) * driveProgress(drives[1]), floor - 16, 1), drives[1], false)
  // der Bus kommt von rechts und steht zur Abfahrt an der Haltestelle
  // (mittel: auf der Straße vor dem Haus, sonst fährt er hinter die Schrift)
  if (trip && trip.line) drawBus(p.at(right + 15 * k + (large ? 40 : small ? 8 : 150) * clamp(minsUntil(at(trip.dep)) / 40), large || small ? floor : floor + 14, k), trip.product, sc.dark)
  drawFall(p, W, floor, sc)
  w.backgroundImage = ctx.getImage()

  const quiet = data.home && !rows.length
  const status = stale ? 'offline' : !data.home ? '' : quiet ? (large ? 'alles ruhig' : 'nichts an') : rows.length === 1 ? '1 Ding läuft' : `${rows.length} Dinge laufen`
  const sub = [wx ? `${wx.temp}°` : '', status].filter(Boolean).join(' · ')
  const notes = lifeRows(data, sc)
  const idle = { sym: 'moon.zzz.fill', label: large ? 'Gerade ist nichts an' : 'Alles ruhig', color: C.muted }
  // Drei Zeilen: Ein laufendes Spiel hat immer eine davon, was dafür wegfällt, zeigen die Fenster (klein: nur, wenn nichts an ist)
  const live = liveGames(data).map((g) => gameLine(g, data))
  const shown = live.length ? rows.slice(0, 2) : rows
  // ist nichts an, steht da, was sonst noch zählt
  const lines = [...shown, ...live].length ? [...shown, ...live, ...notes] : notes.length ? notes : [idle]

  if (small) {
    w.setPadding(12, 13, 9, 13)
    w.addSpacer()
    homeRow(w, rows[0] || lines[0])
    return
  }
  if (large) {
    w.setPadding(16, 18, 12, 18)
    text(w, greeting(sc), Font.boldRoundedSystemFont(20), C.ink)
    text(w, sub, F.small, C.ink)
    w.addSpacer()
    const panel = w.addStack()
    panel.layoutVertically()
    panel.spacing = 4
    panel.size = new Size(W - 36, ground - 16)
    // ist wenig los, stehen darunter noch Sport, Essen und Todos von heute
    const extra = [...live, ...notes.slice(0, 1)]
    if (data.meal && !(data.home && data.home.cooking)) extra.push({ sym: 'fork.knife', label: data.meal.time ? `${data.meal.time} ${data.meal.title}` : data.meal.title, color: C.muted })
    extra.push(...nextGames(data).slice(0, 1).map((g) => gameLine(g, data)))
    if (data.todos && data.todos.count) extra.push({ sym: 'checklist', label: data.todos.count === 1 ? data.todos.items[0].title : `${data.todos.count} Todos · ${data.todos.items[0].title}`, color: C.muted })
    extra.push(...notes.slice(1))
    for (const r of [...(shown.length ? shown : extra.length > 1 ? [] : [idle]), ...extra].slice(0, 3)) homeRow(panel, r)
    panel.addSpacer()
    return
  }
  // mittel: Text rechts neben dem Haus
  const from = ox + 270 * s + 12
  w.setPadding(14, from, 12, 14)
  const col = w.addStack()
  col.layoutVertically()
  col.size = new Size(W - from - 14, H - 26)
  text(col, greeting(sc), Font.boldRoundedSystemFont(17), C.ink).minimumScaleFactor = 0.7
  text(col, sub, F.small, C.ink)
  col.addSpacer()
  for (const r of lines.slice(0, 3)) {
    homeRow(col, r)
    col.addSpacer(5)
  }
  col.addSpacer(ground - 12)
}

// ───────── Tagesbogen ─────────

const CAL = { blue: '#8FB4D8', berry: '#D58AAE', orange: '#F0A066', yellow: '#E8C35A', lilac: '#BBA2E8', purple: '#9677CC', forest: '#66A985', lime: '#A8D182', coral: '#EE9B86' }
const DAY_FROM = 6 * 60

/** Was als Nächstes kommt: kleine Zeile (Text oder mitlaufende Zeit) und große Zeile */
function nextUp(data) {
  const t = data.trip
  if (t && t.leaveAt && minsUntil(at(t.leaveAt)) < 60 && minsUntil(at(t.dep)) > -1) {
    return minsUntil(at(t.leaveAt)) <= 0
      ? { label: `${t.title} um ${t.startTime}`, big: 'Jetzt los!', urgent: true }
      : { label: `Los um ${t.leaveTime} · ${t.title}`, live: at(t.leaveAt), urgent: true }
  }
  const timed = todayLeft(data).filter((e) => !e.allDay)
  const running = timed.find(isRunning)
  const coming = timed.find((e) => !isRunning(e))
  // läuft gerade ein Spiel und steht in der nächsten Stunde nichts an, steht der Spielstand da
  const game = liveGames(data)[0]
  if (game && !running && !(coming && minsUntil(at(coming.startIso)) <= 60)) return { label: `${game.comp} live · Stand ${asOf(data)}`, big: scoreLine(game), game }
  if (running && !(coming && minsUntil(at(coming.startIso)) <= 30)) return { label: `Jetzt bis ${running.end}`, big: running.title, event: running }
  if (coming) return { labelLive: at(coming.startIso), big: `${coming.title} ${coming.time}`, event: coming }
  if (data.meal && data.meal.time && minutesOf(data.meal.time) > now.getHours() * 60 + now.getMinutes()) return { label: `Kochen um ${data.meal.time}`, big: data.meal.title }
  const later = nextGames(data)[0]
  if (later) return { label: `${later.comp} · ${later.time}`, big: later.title, game: later }
  if (!data.events) return { label: 'Kalender', big: 'Gerade nicht geladen' }
  const next = data.events.tomorrow.find((e) => !e.allDay)
  if (next) return { label: `Morgen um ${next.time}`, big: next.title, event: next }
  // nur Ganztägiges (Urlaub, Ferien): heute vor morgen
  const today = todayLeft(data).find((e) => e.allDay)
  if (today) return { label: 'Heute ganztägig', big: today.title, event: today }
  if (data.events.tomorrow[0]) return { label: 'Morgen', big: data.events.tomorrow[0].title, event: data.events.tomorrow[0] }
  return { label: 'Heute und morgen', big: 'Keine Termine' }
}

function arcWidget(w, data, stale) {
  const size = widgetSize()
  const { width: W, height: H } = size
  const wx = data.weather
  const sc = sceneOf(data)
  const next = nextUp(data)
  const area = large ? 190 : H // oberer Teil mit dem Bogen
  const base = area * (small ? 0.5 : 0.7)
  const rise = area * (small ? 0.34 : 0.52)
  const m = small ? 18 : 26
  const spot = (t) => [m + (W - 2 * m) * t, base - rise * 4 * t * (1 - t)]
  const share = (min) => Math.min(1, Math.max(0, (min - DAY_FROM) / (24 * 60 - DAY_FROM)))
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const here = share(nowMin)

  const { ctx, k: px } = canvas(size)
  const p = pen(ctx, px)
  drawSky(p, W, H, area, sc, null, true)
  const hill = area - (small ? 34 : 32)
  drawHills(p, W, H, hill, sc, small ? 0.5 : 0.7)
  // euer Haus klein auf dem Hügel: dieselben Fenster leuchten; bei langer Schrift in der Mitte ist kein Platz
  const roomy = !small && String(next.big || next.label || '').length <= 20
  if (roomy) {
    const s = large ? 0.24 : 0.17
    drawHouse(p.at(W * 0.17 - 160 * s, hill + 1 - 274 * s, s), data, (data.timers || []).filter((t) => minsUntil(at(t.endIso)) > 0), sc, true)
    const drives = (data.home && data.home.drives) || []
    if (drives[0]) drawCar(p.at(W * 0.86 - W * 0.56 * driveProgress(drives[0]), hill - 5, 0.5), drives[0], false)
    else if (soonTripOf(data) && data.trip.line) drawBus(p.at(W * 0.3 + W * 0.45 * clamp(minsUntil(at(data.trip.dep)) / 40), hill + 2, 0.5), data.trip.product, sc.dark)
    drawGarden(p, data, sc, hill + 1, [[W * 0.76, W * 0.93]], large ? 0.62 : 0.5)
  }
  drawFall(p, W, area, sc, small ? 0.5 : 0.7)
  if (large) p.rect(0, area, W, H - area, '#121917')
  const arc = (from, to) => {
    let d = ''
    for (let i = 0; i <= 60; i++) {
      const [x, y] = spot(from + ((to - from) * i) / 60)
      d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)} `
    }
    return d
  }
  const track = mix(sc.sky.top, '#FFFFFF', 0.26)
  p.line(arc(0, 1), 5, track)
  if (here > 0.01) p.line(arc(0, here), 5, '#F4BE82')
  // Punkte: Termine in ihrer Kalenderfarbe, Essen aprikose; Vergangenes klein
  const dots = ((data.events && data.events.arc) || []).map((e) => ({ min: minutesOf(e.time), c: CAL[String(e.color).replace('cal-', '')] || CAL.blue, past: minsUntil(at(e.endIso)) <= 0 }))
  if (data.meal && data.meal.time) dots.push({ min: minutesOf(data.meal.time), c: '#F4BE82', past: false })
  // Spiele von heute: heller Punkt (Kalenderfarben gehören den Terminen)
  for (const g of gamesToday(data)) dots.push({ min: minutesOf(g.time), c: '#EEF2EC', past: g.state === 'done' })
  for (const d of dots) {
    const [x, y] = spot(share(d.min))
    const r = d.past ? 4 : small ? 6 : 7
    p.dot(x, y, r + 3, mix(sc.sky.top, sc.sky.bottom, y / area))
    p.dot(x, y, r, d.c, d.past ? 0.6 : 1)
  }
  const [sx, sy] = spot(here)
  // Sonne oder Mond wandert über den Bogen; hinter Wolken blasser
  if (sc.dark) drawMoon(p, sx, sy, small ? 9 : 12)
  else if (sc.clear) drawSun(p, sx, sy, small ? 8 : 10.5, sc)
  else {
    p.dot(sx, sy, small ? 9 : 12, '#E4D9B4')
    drawCloud(p, sx - (small ? 7 : 9), sy + (small ? 9 : 12), small ? 0.3 : 0.4, 0.95, mix(sc.sky.top, '#FFFFFF', 0.55))
  }
  if ((sc.birthday || sc.jubilee) && !small) for (const [i, x] of [[0, 0.07], [1, 0.93]]) drawBalloon(p, W * x, 26 + 6 * rnd(i + 430), i ? '#D58AAE' : '#D9695A', W * x, 62, !!sc.jubilee)
  if (gamesToday(data).some((g) => g.state === 'done' && g.result === 'won')) confetti(p, 6, 4, W - 12, area * 0.4, 22)
  w.backgroundImage = ctx.getImage()

  const centered = (el) => {
    el.centerAlignText()
    el.lineLimit = 1
    el.minimumScaleFactor = 0.65
    return el
  }
  w.setPadding(0, small ? 11 : 16, small ? 11 : large ? 12 : 9, small ? 11 : 16)
  w.addSpacer(small ? base + 4 : area * 0.37)
  if (next.labelLive) centered(liveRelative(w, next.labelLive, F.small, C.ink))
  else centered(text(w, next.label, F.small, C.ink))
  // lange Zeilen (Spielstände) kleiner, sonst laufen sie über den Bogen
  const bigFont = Font.boldRoundedSystemFont(small ? 16 : next.big && next.big.length > 20 ? 16 : 20)
  if (next.live) centered(liveRelative(w, next.live, bigFont, next.urgent ? C.accent : C.ink))
  else centered(text(w, next.big, bigFont, next.urgent ? C.accent : C.ink))
  if (large) w.addSpacer(area * 0.63 - 40 - 24)
  else w.addSpacer()

  // Zeile auf dem Hügel: Todos, Timer oder Essen, Wetter
  const row = hstack(w, 5)
  const n = data.todos ? data.todos.count : 0
  symbol(row, n ? 'checklist' : 'checkmark.circle.fill', 12, C.ok)
  text(row, n ? (n === 1 ? '1 Todo' : `${n} Todos`) : 'Alles erledigt', F.small, C.ink)
  row.addSpacer()
  const timer = (data.timers || []).find((t) => minsUntil(at(t.endIso)) > 0)
  const game = [...liveGames(data), ...nextGames(data)].find((g) => !next.game || g.title !== next.game.title)
  if (!small && timer) {
    symbol(row, isWash(timer.label) ? 'washer' : 'timer', 12, C.accent)
    text(row, `fertig ${timer.end}`, F.small, C.ink)
    row.addSpacer()
  } else if (!small && !large && game && (game.state === 'live' || !data.meal)) {
    symbol(row, GAME_ICON[game.kind], 12, C.accent)
    text(row, game.state === 'live' ? scoreLine(game) : `${game.time} ${game.title}`, F.small, C.ink)
    row.addSpacer()
  } else if (!small && sc.rainSoon) {
    symbol(row, 'umbrella.fill', 12, C.me)
    text(row, `Regen ab ${clock(sc.rainSoon)}`, F.small, C.ink)
    row.addSpacer()
  } else if (!small && data.meal) {
    symbol(row, 'fork.knife', 12, C.accent)
    text(row, data.meal.time ? `${data.meal.time} ${data.meal.title}` : data.meal.title, F.small, C.ink)
    row.addSpacer()
  }
  if (stale) symbol(row, 'wifi.slash', 11, C.muted)
  if (wx) {
    symbol(row, weatherSymbol(wx.code, wx.isDay), 13, C.me)
    text(row, small ? `${wx.temp}°` : `${wx.temp}° bis ${wx.max}°`, F.small, C.ink)
  }
  if (large) {
    w.addSpacer(18)
    // was groß im Bogen steht, nicht noch mal in der Liste
    agenda(w, data, { ...pickFocus(data), shown: next.event || null, game: next.game }, 7)
    w.addSpacer()
  }
}

// ───────── Foto des Tages ─────────

/** Verkleinern: Widgets haben nur ca. 30 MB Speicher, ein großes Foto braucht davon schon ein Drittel */
function smaller(img) {
  const k = 1100 / Math.max(img.size.width, img.size.height)
  if (k >= 1) return img
  const width = Math.round(img.size.width * k)
  const height = Math.round(img.size.height * k)
  const ctx = new DrawContext()
  ctx.size = new Size(width, height)
  ctx.opaque = true
  ctx.respectScreenScale = false
  ctx.drawImageInRect(img, new Rect(0, 0, width, height))
  return ctx.getImage()
}

/** Foto laden; dasselbe Bild nur einmal am Tag übertragen */
async function loadPhoto(photo) {
  const file = fm.joinPath(fm.documentsDirectory(), 'haushaltsboard-foto-klein.jpg')
  const idFile = fm.joinPath(fm.documentsDirectory(), 'haushaltsboard-foto-klein.txt')
  const have = fm.fileExists(file) && fm.fileExists(idFile)
  if (have && (!photo || fm.readString(idFile) === photo.id)) return fm.readImage(file)
  if (!photo) return null
  try {
    const req = new Request(photo.url)
    req.timeoutInterval = 20
    const img = smaller(await req.loadImage())
    fm.writeImage(file, img)
    fm.writeString(idFile, photo.id)
    return img
  } catch (e) {
    return have ? fm.readImage(file) : null
  }
}

async function photoWidget(w, data, stale) {
  const size = widgetSize()
  const { width: W, height: H } = size
  const img = await loadPhoto(data.photo)
  const sc = sceneOf(data)
  const { ctx, k: px } = canvas(size)
  const p = pen(ctx, px)
  p.rect(0, 0, W, H, '#141A18')
  // Hochformat im breiten Widget: Bild links, Text rechts, sonst wären Köpfe abgeschnitten
  const split = !small && !large && !!img && img.size.height > img.size.width
  const box = split ? H * 0.86 : W
  if (img) {
    const k = Math.max(box / img.size.width, H / img.size.height)
    const iw = img.size.width * k
    const ih = img.size.height * k
    // eher oben anschneiden als unten: Gesichter sind meist in der oberen Hälfte
    ctx.drawImageInRect(img, new Rect(((box - iw) / 2) * px, (H - ih) * 0.35 * px, iw * px, ih * px))
    if (split) p.rect(box, 0, W - box, H, '#141A18')
    else {
      // nachts ist das Foto dunkler, bei Sonnenuntergang wärmer; Regen, Schnee und Nebel ziehen darüber
      if (sc.dark) p.rect(0, 0, W, H, '#0F1722', 0.3 * (1 - sc.light))
      if (sc.glow > 0.2) p.rect(0, 0, W, H, '#F09A55', 0.14 * sc.glow)
      const from = Math.round(H * (large ? 0.6 : 0.3))
      for (let y = from; y < H; y += 1) p.rect(0, y, W, 1, '#0A0F0D', 0.84 * Math.min(1, ((y - from) / (H - from)) * 1.45))
    }
  }
  if (img) {
    drawFall(p, box, H, sc, 0.55)
    if (sc.special === 'advent' || sc.special === 'weihnachten')
      for (let i = 0; i <= box / 17; i++) {
        const x = 8 + i * 17
        const y = 7 + 6 * Math.sin((i * Math.PI) / 4) ** 2
        const lit = rnd(i + 440) > 0.3
        if (lit) p.dot(x, y, 6, BULBS[i % 5], 0.3)
        p.dot(x, y, 2.4, BULBS[i % 5], lit ? 1 : 0.55)
      }
    if (sc.birthday || sc.jubilee) [[0.12, 0], [0.2, 1]].forEach(([x, i]) => drawBalloon(p, box * x, 28 + i * 9, i ? '#8FB4D8' : '#D9695A', box * 0.16, 74, !!sc.jubilee))
    if (sc.special === 'silvester' || gamesToday(data).some((g) => g.state === 'done' && g.result === 'won')) confetti(p, 4, 4, box - 8, H * 0.4, 24)
  }
  w.backgroundImage = ctx.getImage()

  const df = new DateFormatter()
  df.locale = 'de_DE'
  df.dateFormat = small ? 'EEE d. MMM' : 'EEEE, d. MMMM'
  const wx = data.weather
  const next = nextUp(data)
  const headline = (parent, dateFont) => {
    const r = hstack(parent, 5)
    text(r, df.string(now), dateFont, C.ink).minimumScaleFactor = 0.7
    if (small || split) return
    r.addSpacer()
    if (stale) symbol(r, 'wifi.slash', 11, C.muted)
    if (wx) {
      symbol(r, weatherSymbol(wx.code, wx.isDay), 15, C.accent)
      text(r, `${wx.temp}°`, F.title, C.ink)
    }
  }
  const upcoming = (parent) => {
    if (next.labelLive) liveRelative(parent, next.labelLive, F.small, C.accent)
    else text(parent, next.label, F.small, C.accent)
    if (next.live) liveRelative(parent, next.live, F.title, C.ink)
    else text(parent, next.big, F.title, C.ink, split ? 2 : 1)
  }

  if (!img) {
    w.setPadding(14, 16, 14, 16)
    headline(w, F.title)
    w.addSpacer()
    text(w, small ? 'Noch kein Foto für Besuch erlaubt.' : 'Noch kein Foto da. Erlaube am Handy unter „Fotos“ mindestens ein Bild auch im Besuchsmodus.', F.small, C.muted, 4)
    return
  }
  if (split) {
    w.setPadding(14, box + 14, 14, 12)
    const col = w.addStack()
    col.layoutVertically()
    col.size = new Size(W - box - 26, H - 28)
    df.dateFormat = 'EEE d. MMM'
    headline(col, Font.boldRoundedSystemFont(18))
    if (wx) {
      col.addSpacer(3)
      const r = hstack(col, 5)
      symbol(r, weatherSymbol(wx.code, wx.isDay), 14, C.accent)
      text(r, `${wx.temp}° bis ${wx.max}°`, F.small, C.ink)
    }
    col.addSpacer()
    upcoming(col)
    return
  }
  w.setPadding(12, 14, 12, 14)
  // oben rechts als kleine Pille: was zuhause gerade läuft
  const running = data.home ? homeRows(data, (data.timers || []).filter((t) => minsUntil(at(t.endIso)) > 0)) : []
  if (running.length) {
    const line = w.addStack()
    line.addSpacer()
    const pill = line.addStack()
    pill.centerAlignContent()
    pill.spacing = 6
    pill.backgroundColor = new Color('#0E1412', 0.62)
    pill.cornerRadius = 11
    pill.setPadding(5, 8, 5, 8)
    for (const r of running.slice(0, small ? 3 : 5)) symbol(pill, r.sym, 12, r.color)
    if (running.length === 1 && !small) text(pill, running[0].label, F.small, C.ink)
  }
  w.addSpacer()
  headline(w, small ? F.small : Font.boldRoundedSystemFont(large ? 20 : 17))
  w.addSpacer(small ? 1 : 3)
  if (small) text(w, next.live ? next.label : next.big, F.title, C.ink).minimumScaleFactor = 0.65
  else upcoming(w)
}

const PICTURES = { haus: houseWidget, bogen: arcWidget, foto: photoWidget }

// ───────── Übersicht: die Fokus-Karte ist eine kleine Szene ─────────

/** Himmel, Wetter und Hügel hinter der Fokus-Karte; `house` = unser Haus steht groß rechts, `calm` = unten ist noch Platz */
function scenePicture(data, W, H, house, calm) {
  const sc = sceneOf(data)
  const { ctx, k } = canvas({ width: W, height: H })
  const p = pen(ctx, k)
  const floor = H - (house ? 14 : 10)
  drawSky(p, W, H, floor, sc, !calm ? null : house ? [W * 0.56, 24, 10] : small ? [W - 24, 98, 9] : [30, H - 34, 7], !house)
  drawHills(p, W, H, floor - 6, sc, 0.7)
  if (house) {
    const s = (H - 24) / 218
    const ox = W - 262 * s
    const timers = (data.timers || []).filter((t) => minsUntil(at(t.endIso)) > 0)
    drawHouse(p.at(ox, floor - 274 * s, s), data, timers, sc)
    p.rect(0, floor, W, H - floor, sc.snowy ? (sc.dark ? '#8E9CA8' : '#C9D5DC') : mix(sc.sky.hill, '#000000', 0.35))
    drawGarden(p, data, sc, floor, [[ox + 66 * s, W * 0.5]], 0.6)
  }
  // mittel: das Haus klein unten rechts, mit denselben Fenstern
  if (!house && calm && !small) drawHouse(p.at(W - 32 - 160 * 0.22, floor - 3 - 274 * 0.22, 0.22), data, (data.timers || []).filter((t) => minsUntil(at(t.endIso)) > 0), sc, true)
  drawFall(p, W, floor, sc, house ? 1 : 0.8)
  if (gamesToday(data).some((g) => g.state === 'done' && g.result === 'won')) confetti(p, 4, 4, W - 8, H * 0.5, 18)
  return ctx.getImage()
}

/** Fokus-Karte mit Szene dahinter; darauf gilt helle Schrift, danach wieder die normalen Farben */
function sceneCard(card, data, focus, W, H, house) {
  card.layoutVertically()
  card.size = new Size(W, H)
  card.cornerRadius = 16
  card.backgroundImage = scenePicture(data, W, H, house, focus.kind === 'day' || focus.kind === 'tomorrow')
  const before = { ...C }
  Object.assign(C, ON_PICTURE)
  const inner = vstack(card, 1)
  // neben dem Haus endet die Schrift früher
  if (house) inner.size = new Size(W * 0.56, 0)
  focusCard(inner, data, focus)
  card.addSpacer()
  Object.assign(C, before)
}

/** Der Hintergrund der Übersicht nimmt die Stimmung ganz leicht auf (Regen kühl, Abendrot warm, Ast golden …) */
function moodColors(data) {
  const sc = sceneOf(data)
  const tint = sc.jubilee || sc.birthday ? '#D58AAE' : liveGames(data).length ? '#6FA36B' : sc.raining || sc.storm ? '#5F8FB8' : sc.snowing || sc.snowy ? '#A9C7E6' : sc.glow > 0.4 ? '#E08A4A' : data.home && data.home.ast ? '#E8B95A' : sc.hot ? '#E8B95A' : null
  if (!tint) return [C.bgTop, C.bgBottom]
  const [top, bottom] = [PALETTE.bgTop, PALETTE.bgBottom]
  return [dyn(mix(top[0], tint, 0.1), mix(top[1], tint, 0.12)), dyn(mix(bottom[0], tint, 0.26), mix(bottom[1], tint, 0.2))]
}

// ───────── Widget bauen ─────────

async function build() {
  const w = new ListWidget()
  // Farbverlauf nur ohne Bild: In Scriptable liegt er über `backgroundImage` und verdeckt es (Screenshot Jonathan 27.12.2026)
  const gradient = (colors = [C.bgTop, C.bgBottom]) => {
    const g = new LinearGradient()
    g.colors = colors
    g.locations = [0, 1]
    w.backgroundGradient = g
  }
  w.url = APP
  w.setPadding(small ? 13 : 14, 14, 12, 14)

  const res = await load()
  if (res.error) {
    gradient()
    eyebrow(w, 'house.fill', 'Haushaltsboard')
    w.addSpacer(6)
    text(w, res.error === 'Link ungültig oder erneuert' ? 'Link erneuert? Code in der App neu kopieren.' : res.error, F.small, C.muted, 3)
    return w
  }
  const data = res.data
  const focus = pickFocus(data)

  // bei einem bevorstehenden Weg oder laufenden Spiel öfter aktualisieren (Verspätungen, Spielstand; das iPhone entscheidet am Ende selbst); der Countdown läuft ohnehin von selbst
  const soonTrip = focus.kind === 'trip' && minsUntil(at(focus.trip.leaveAt)) < 60
  w.refreshAfterDate = new Date(now.getTime() + (soonTrip || liveGames(data).length ? 5 : 15) * 60 * 1000)

  if (view) {
    await PICTURES[view](w, data, res.stale)
    // sobald sich im Bild etwas ändert (Timer fertig, jemand kommt an), sonst alle 15 Min
    const soon = [...(data.timers || []).map((t) => t.endIso), ...((data.home && data.home.drives) || []).map((d) => d.etaIso)].map((x) => minsUntil(at(x)) + 0.5).filter((x) => x > 1)
    const wait = Math.min(soonTrip || liveGames(data).length || (data.home && data.home.drives.length) ? 5 : 15, ...soon)
    w.refreshAfterDate = new Date(now.getTime() + wait * 60 * 1000)
    return w
  }

  const size = widgetSize()
  if (small) {
    // klein: die Szene füllt das ganze Widget
    Object.assign(C, ON_PICTURE)
    w.backgroundImage = scenePicture(data, size.width, size.height, false, focus.kind === 'day' || focus.kind === 'tomorrow')
    focusCard(w, data, focus)
    w.addSpacer()
    // unten noch eine Zeile: laufender Timer, sonst die Todos von heute
    const timer = (data.timers || [])[0]
    if (timer && focus.kind !== 'trip') {
      timerRow(w, timer)
      w.addSpacer(3)
    } else if (liveGames(data).length && focus.kind !== 'trip') {
      gameRow(w, liveGames(data)[0])
      w.addSpacer(3)
    } else if (data.todos && data.todos.count && (focus.kind === 'day' || focus.kind === 'tomorrow')) {
      const r = hstack(w, 5)
      symbol(r, 'checklist', 11, C.accent)
      text(r, data.todos.count === 1 ? '1 Todo heute' : `${data.todos.count} Todos heute`, F.small, C.ink)
      w.addSpacer(3)
    }
    footer(w, data, res.stale)
    return w
  }

  gradient(moodColors(data))
  if (large) {
    const card = w.addStack()
    card.setPadding(12, 12, 10, 12)
    sceneCard(card, data, focus, size.width - 28, 128, true)
    w.addSpacer(12)
    eyebrow(w, focus.kind === 'tomorrow' ? 'calendar' : 'list.bullet', focus.kind === 'tomorrow' ? 'Morgen' : 'Heute noch', C.muted)
    w.addSpacer(6)
    const used = agenda(w, data, focus, 8)
    w.addSpacer()
    // wenig los: Wetter der nächsten Stunden unten
    const hours = (data.weather && data.weather.hours) || []
    if (used <= 6 && hours.length && focus.kind !== 'tomorrow') {
      hourStrip(w, hours, 5)
      w.addSpacer(6)
    }
    footer(w, data, res.stale)
    return w
  }

  // mittel: links der Fokus als Karte, rechts was sonst noch ansteht
  const row = w.addStack()
  row.layoutHorizontally()
  row.spacing = 12
  const card = row.addStack()
  card.setPadding(10, 11, 10, 11)
  sceneCard(card, data, focus, 150, size.height - 26, false)

  const right = vstack(row, 0)
  right.addSpacer(2)
  const used = agenda(right, data, focus, 4)
  right.addSpacer()
  // wenig los: unten rechts das Wetter der nächsten Stunden statt leerer Fläche
  const hours = (data.weather && data.weather.hours) || []
  if (used <= 2 && hours.length && focus.kind !== 'tomorrow') {
    hourStrip(right, hours, 3)
    right.addSpacer(4)
  }
  footer(right, data, res.stale)
  return w
}

const widget = await build()
if (config.runsInWidget) {
  Script.setWidget(widget)
} else if (small) {
  await widget.presentSmall()
} else if (large) {
  await widget.presentLarge()
} else {
  await widget.presentMedium()
}
Script.complete()
