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
const C = {
  bgTop: dyn('#FFFFFF', '#1E2824'),
  bgBottom: dyn('#EEF2EA', '#121917'),
  card: dyn('#F4EDE4', '#26302C'),
  ink: dyn('#1D2925', '#EEF2EC'),
  muted: dyn('#55635D', '#A2AFA8'),
  accent: dyn('#A84E1C', '#F4BE82'),
  accentSoft: dyn('#FCEBDC', '#3D2C19'),
  me: dyn('#2F5D86', '#A9C7E6'),
  ok: dyn('#4A7034', '#BCD49A'),
  okSoft: dyn('#E3EDD8', '#24301A'),
  warn: dyn('#8A6A12', '#ECD18A'),
  warnSoft: dyn('#F6ECCB', '#383017'),
  late: dyn('#B3412F', '#F0897A'),
  lateSoft: dyn('#F8DEDA', '#3A1E1C'),
}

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
// auf den Bildern steht immer helle Schrift
if (view) {
  Object.assign(C, { bgTop: new Color('#1E2824'), bgBottom: new Color('#121917'), ink: new Color('#EEF2EC'), muted: new Color('#A2AFA8'), accent: new Color('#F4BE82'), me: new Color('#A9C7E6'), ok: new Color('#BCD49A'), late: new Color('#F0897A') })
}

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
const GAME_ICON = { football: 'soccerball', basketball: 'basketball.fill', darts: 'target' }
/** „Nürnberg 57:58 Heidelberg“, ohne Stand „Nürnberg – Heidelberg“ */
const scoreLine = (g) => (g.score ? g.title.replace(' – ', ` ${g.score} `) : g.title)
/** Uhrzeit der Daten: Das iPhone aktualisiert selten, der Spielstand ist nie sekundengenau */
const asOf = (data) => {
  const df = new DateFormatter()
  df.dateFormat = 'HH:mm'
  return df.string(new Date(data.updated))
}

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
    text(parent, 'Heute keine Termine mehr', F.small, C.muted)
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
      text(r, 'Keine Todos für heute', F.body, C.muted)
    })
  }
  // Rest auffüllen, damit das Widget nicht leer wirkt: Ergebnisse von heute, Einkauf, morgen früh
  for (const g of doneGames(data).slice(0, large ? 2 : 1)) add(() => gameRow(parent, g))
  const shop = data.shopping
  if (shop && shop.count) {
    add(() => {
      const r = hstack(parent, 6)
      symbol(r, 'cart', 11, C.accent)
      text(r, `${shop.count} im Einkauf · ${shop.items.slice(0, 3).join(', ')}`, F.body, C.ink)
    })
  }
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
      const n = (rest.match(/-?[\d.]+/g) || []).map(Number)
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
    line(d, width, c) {
      const { path, ends } = parse(d)
      ctx.addPath(path)
      ctx.setStrokeColor(col(c))
      ctx.setLineWidth(width * s)
      ctx.strokePath()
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

// ───────── Himmel ─────────

const minutesOf = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

/** Tageszeit am Himmel: Tag, Nacht oder rund um Sonnenauf- und -untergang */
function skyPhase(wx) {
  const m = now.getHours() * 60 + now.getMinutes()
  const up = wx && wx.sunrise ? minutesOf(wx.sunrise) : 420
  const down = wx && wx.sunset ? minutesOf(wx.sunset) : 1140
  if (Math.abs(m - up) <= 40 || Math.abs(m - down) <= 40) return 'dusk'
  return m > up && m < down ? 'day' : 'night'
}

// durchgehend so dunkel, dass weiße Schrift überall gut lesbar bleibt
const SKY = {
  day: { top: '#28587C', bottom: '#417A98', hill: '#2F5E45', hillBack: '#3B6E55', wall: '#8A7565', off: '#4A4844' },
  dusk: { top: '#2A2744', bottom: '#94502F', hill: '#1F3529', hillBack: '#33483A', wall: '#665149', off: '#302B2D' },
  night: { top: '#0F1722', bottom: '#1C2B3B', hill: '#15231B', hillBack: '#1B2D26', wall: '#4B413E', off: '#26262A' },
}

const isRain = (c) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95
const isSnow = (c) => (c >= 71 && c <= 77) || c === 85 || c === 86

/** Himmel mit Sternen, Wolken, Regen oder Schnee; `floor` = bis wohin er sichtbar ist */
function drawSky(p, W, H, floor, phase, code) {
  const sky = SKY[phase]
  // Verlauf aus ganzen 2-Punkt-Streifen, sonst sieht man Nähte
  for (let y = 0; y < H; y += 2) p.rect(0, y, W, 2, mix(sky.top, sky.bottom, Math.min(1, y / floor)))
  // feste Streuung, damit das Bild beim Aktualisieren nicht springt
  const spread = (n, fn) => {
    for (let i = 1; i <= n; i++) fn(((i * 0.618034) % 1) * W, ((i * 0.754878) % 1) * floor, i)
  }
  if (phase === 'night' && code <= 2) spread(Math.round((W * floor) / 2200), (x, y, i) => p.dot(x, y * 0.8, i % 3 ? 0.7 : 1.1, '#D6E4F2', 0.8))
  if (code >= 2) {
    const cloud = (x, y, k) => {
      const a = phase === 'day' ? 0.24 : 0.1
      p.fill(`M${x} ${y} C${x - 14 * k} ${y} ${x - 14 * k} ${y - 16 * k} ${x + 2 * k} ${y - 16 * k} C${x + 6 * k} ${y - 32 * k} ${x + 32 * k} ${y - 32 * k} ${x + 36 * k} ${y - 17 * k} C${x + 54 * k} ${y - 20 * k} ${x + 56 * k} ${y} ${x + 42 * k} ${y} Z`, '#FFFFFF', a)
    }
    cloud(W * 0.62, floor * 0.3, 0.9)
    if (code >= 3) cloud(W * 0.1, floor * 0.52, 0.7)
  }
  if (isRain(code)) spread(Math.round((W * floor) / 1500), (x, y) => p.line(`M${x} ${y} L${x - 2} ${y + 7}`, 1, mix(sky.bottom, '#CFE3F5', 0.45)))
  if (isSnow(code)) spread(Math.round((W * floor) / 1200), (x, y, i) => p.dot(x, y, i % 3 ? 1.3 : 2, '#FFFFFF', 0.85))
}

// ───────── Unser Haus ─────────

const LIT = '#F0D794'
const TV_LIGHT = '#A9C7E6'

/** Symbole in den Fenstern, je 44 × 46; `c` = Farbe, `bg` = Fenster */
const WINDOW_ART = {
  ast(p, c, bg, on) {
    p.line('M9 41 C12 32 18 30 21 24 C24 17 30 16 34 8', 2.6, c)
    p.line('M21 24 C17 22 13 18 14 12', 1.8, c)
    p.line('M25 18 C30 20 34 24 34 30', 1.8, c)
    if (on) for (const [x, y] of [[13, 33], [21, 24], [28, 15], [34, 8], [14, 12], [34, 30]]) p.dot(x, y, 2.4, '#C4551C')
  },
  music(p, c) {
    p.oval(14.5, 33, 5, 4, c)
    p.oval(30.5, 30, 5, 4, c)
    p.line('M18.4 33 L18.4 14', 2.2, c)
    p.line('M34.4 30 L34.4 11', 2.2, c)
    p.fill('M17.3 13 L35.5 9.4 L35.5 15.4 L17.3 19 Z', c)
  },
  tv(p, c, bg) {
    p.round(7, 11, 30, 20, 3, c)
    p.round(9.5, 13.5, 25, 15, 1.5, bg)
    p.line('M16 35 L28 35', 2.4, c)
  },
  film(p, c, bg) {
    WINDOW_ART.tv(p, c, bg)
    p.fill('M19 16.5 L27 21 L19 25.5 Z', c)
  },
  playstation(p, c, bg) {
    p.fill('M13 15 C18 13 26 13 31 15 C37 17 40 32 36 34 C32 36 31 28 27 27 L17 27 C13 28 12 36 8 34 C4 32 7 17 13 15 Z', c)
    p.line('M13 20.5 L18 20.5', 1.8, bg)
    p.line('M15.5 18 L15.5 23', 1.8, bg)
    p.dot(28, 18.6, 1.4, bg)
    p.dot(31, 21.6, 1.4, bg)
  },
  washer(p, c, bg) {
    p.round(10, 7, 24, 32, 4, c)
    p.dot(22, 26, 8.4, bg)
    p.dot(22, 26, 5.4, c)
    p.line('M14.5 12.5 L20 12.5', 2, bg)
    p.dot(29, 12.5, 1.6, bg)
  },
  timer(p, c, bg) {
    p.dot(22, 24, 13, c)
    p.dot(22, 24, 10, bg)
    p.line('M22 24 L22 17.5', 2.2, c)
    p.line('M22 24 L26.5 26.5', 2.2, c)
  },
  cook(p, c, bg, on) {
    p.round(10, 23, 24, 15, 4, c)
    p.line('M7 25.5 L37 25.5', 2.8, c)
    if (on) for (const x of [17, 27]) p.line(`M${x} 19 C${x - 4} 16 ${x + 4} 12 ${x} 8`, 2, c)
    else p.line('M19 20 L25 20', 2.4, c)
  },
}

const isWash = (label) => /w(a|ä)sch|trockner/i.test(label)
const PERSON = (color) => (/b$|berry/.test(color) ? '#D58AAE' : '#8FB4D8')

/** Haus in eigenen Koordinaten: 212 breit (54–266), Boden bei y = 274, Kamin bis y = 60 */
function drawHouse(p, home, timers, phase, code) {
  const sky = SKY[phase]
  const cooking = home && home.cooking
  if (cooking) for (const [x, y, r, a] of [[218, 66, 6, 0.4], [225, 52, 8, 0.28], [222, 35, 10, 0.18]]) p.dot(x, y, r, '#E7ECE5', a)
  p.rect(206, 78, 18, 40, '#5A3326')
  p.rect(203, 74, 24, 7, '#6B3E2E')
  p.rect(70, 126, 180, 148, sky.wall)
  p.fill('M50 132 L160 62 L270 132 Z', '#7A3F28')
  if (isSnow(code)) p.fill('M50 132 L160 62 L270 132 L246 126 L222 117 L190 100 L160 82 L128 99 L98 118 L74 126 Z', '#F3F5F0')
  // Dachfenster: leuchtet, sobald irgendwas läuft
  const timer = timers[0]
  const tv = home && home.tv
  const slots = [
    [84, 142, 'ast', home && home.ast, LIT],
    [138, 142, 'music', home && home.music, LIT],
    [192, 142, tv ? tv.kind : 'tv', tv, TV_LIGHT],
    [84, 208, timer && !isWash(timer.label) ? 'timer' : 'washer', timer, LIT],
    [192, 208, 'cook', cooking, LIT],
  ]
  p.dot(160, 107, 11, slots.some((s) => s[3]) ? LIT : sky.off)
  for (const [x, y, art, on, light] of slots) {
    const bg = on ? light : sky.off
    if (on) p.round(x - 5, y - 5, 54, 56, 9, light, 0.16)
    p.round(x, y, 44, 46, 5, bg)
    WINDOW_ART[art](p.at(x, y), on ? (light === TV_LIGHT ? '#1C3247' : '#5A3F0A') : mix(sky.off, '#FFFFFF', 0.2), bg, !!on)
    p.rect(x - 2, y + 46, 48, 3, mix(sky.wall, '#000000', 0.25))
  }
  p.fill('M144 274 L144 224 C144 206 176 206 176 224 L176 274 Z', '#A84E1C')
  p.dot(169, 247, 2.2, '#F7E4AA')
}

/** Auto auf dem Weg nach Hause: je weiter, desto näher am Haus */
function drawCar(p, drive) {
  const c = PERSON(drive.color)
  p.fill('M0 14 L0 9 C0 6 3 5 7 5 L12 0 L23 0 L29 5 C34 6 35 7 35 10 L35 14 Z', c)
  p.fill('M10 5 L13.4 1.6 L17 1.6 L17 5 Z M18.6 5 L18.6 1.6 L22.2 1.6 L26 5 Z', '#16202C', 0.7)
  p.dot(8, 14, 3.4, '#0A0F0D')
  p.dot(27, 14, 3.4, '#0A0F0D')
  p.dot(34, 9, 1.5, '#F7E4AA')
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
    rows.push({ sym: 'car.fill', label: large ? (d.name === data.name ? `Du bist um ${d.eta} da` : `${d.name} kommt um ${d.eta}`) : `${d.name} ${d.eta}`, color: new Color(PERSON(d.color)), late: d.delayMin >= 3 ? `+${d.delayMin}` : null })
  }
  for (const t of timers) rows.push({ sym: isWash(t.label) ? 'washer' : 'timer', label: t.label, until: at(t.endIso), end: t.end, color: C.accent })
  if (h.cooking) rows.push({ sym: 'fork.knife', label: h.cooking.title, color: C.accent })
  if (h.tv) rows.push({ sym: { playstation: 'gamecontroller.fill', film: 'film', tv: 'tv.fill' }[h.tv.kind], label: h.tv.kind === 'film' ? h.tv.title : `${h.tv.title} läuft`, color: new Color(TV_LIGHT) })
  if (h.music) rows.push({ sym: 'music.note', label: `${h.music.title} · ${h.music.speaker}`, color: C.accent })
  if (h.ast) rows.push({ sym: 'leaf.fill', label: 'Der Ast leuchtet', color: C.ok })
  return rows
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
  const phase = skyPhase(wx)
  const code = wx ? wx.code : 0
  const timers = (data.timers || []).filter((t) => minsUntil(at(t.endIso)) > 0)
  const rows = homeRows(data, timers)

  // Boden und Haus: groß = Mitte, mittel = links, klein = ganze Fläche
  const ground = large ? 78 : small ? 34 : 20
  const s = large ? W / 330 : (H - ground - 8) / 218
  const floor = H - ground
  const ox = large ? (W - 320 * s) / 2 : small ? W / 2 - 160 * s : 18 - 50 * s
  const { ctx, k: px } = canvas(size)
  const p = pen(ctx, px)
  drawSky(p, W, H, floor, phase, code)
  if (large && phase !== 'dusk' && code <= 2) {
    p.dot(W - 40, 40, 16, phase === 'day' ? '#F2CF73' : '#F7E4AA')
    if (phase === 'night') p.dot(W - 47, 35, 14, mix(SKY.night.top, SKY.night.bottom, 0.12))
  }
  p.fill(`M0 ${floor - 24} Q${W * 0.25} ${floor - 58} ${W * 0.55} ${floor - 30} Q${W * 0.8} ${floor - 12} ${W} ${floor - 44} L${W} ${H} L0 ${H} Z`, SKY[phase].hillBack)
  p.fill(`M0 ${floor - 8} Q${W * 0.3} ${floor - 26} ${W * 0.62} ${floor - 10} Q${W * 0.85} ${floor - 2} ${W} ${floor - 20} L${W} ${H} L0 ${H} Z`, SKY[phase].hill)
  const house = p.at(ox, floor - 274 * s, s)
  drawHouse(house, data.home, timers, phase, code)
  p.rect(0, floor, W, ground, '#0E1412')
  if (isSnow(code)) p.rect(0, floor - 1, W, 3, '#F3F5F0')
  const drives = (data.home && data.home.drives) || []
  // links vom Haus ist wenig Platz: Das Auto kommt aus dem Bild gefahren und hält neben der Wand
  const k = large ? 1 : 0.62
  if (drives[0]) drawCar(p.at(-20 * k + (ox + 68 * s - 17 * k) * driveProgress(drives[0]), floor - 16 * k, k), drives[0])
  if (drives[1] && large) drawCar(p.at(W - 14 - (W - 14 - (ox + 252 * s)) * driveProgress(drives[1]), floor - 16, 1), drives[1])
  w.backgroundImage = ctx.getImage()

  const quiet = data.home && !rows.length
  const status = stale ? 'offline' : !data.home ? '' : quiet ? (large ? 'alles ruhig' : 'nichts an') : rows.length === 1 ? '1 Ding läuft' : `${rows.length} Dinge laufen`
  const sub = [wx ? `${wx.temp}°` : '', status].filter(Boolean).join(' · ')
  const idle = { sym: 'moon.zzz.fill', label: large ? 'Gerade ist nichts an' : 'Alles ruhig', color: C.muted }
  // Drei Zeilen: Ein laufendes Spiel hat immer eine davon, was dafür wegfällt, zeigen die Fenster (klein: nur, wenn nichts an ist)
  const live = liveGames(data).map((g) => gameLine(g, data))
  const shown = live.length ? rows.slice(0, 2) : rows
  const lines = [...shown, ...live].length ? [...shown, ...live] : [idle]

  if (small) {
    w.setPadding(12, 13, 9, 13)
    w.addSpacer()
    homeRow(w, rows[0] || lines[0])
    return
  }
  if (large) {
    w.setPadding(16, 18, 12, 18)
    text(w, 'Zuhause', Font.boldRoundedSystemFont(20), C.ink)
    text(w, sub, F.small, C.ink)
    w.addSpacer()
    const panel = w.addStack()
    panel.layoutVertically()
    panel.spacing = 4
    panel.size = new Size(W - 36, ground - 16)
    // ist wenig los, stehen darunter noch Sport, Essen und Todos von heute
    const extra = [...live]
    if (data.meal && !(data.home && data.home.cooking)) extra.push({ sym: 'fork.knife', label: data.meal.time ? `${data.meal.time} ${data.meal.title}` : data.meal.title, color: C.muted })
    extra.push(...nextGames(data).slice(0, 1).map((g) => gameLine(g, data)))
    if (data.todos && data.todos.count) extra.push({ sym: 'checklist', label: data.todos.count === 1 ? data.todos.items[0].title : `${data.todos.count} Todos · ${data.todos.items[0].title}`, color: C.muted })
    for (const r of [...(shown.length ? shown : [idle]), ...extra].slice(0, 3)) homeRow(panel, r)
    panel.addSpacer()
    return
  }
  // mittel: Text rechts neben dem Haus
  const left = ox + 270 * s + 12
  w.setPadding(14, left, 12, 14)
  const col = w.addStack()
  col.layoutVertically()
  col.size = new Size(W - left - 14, H - 26)
  text(col, 'Zuhause', Font.boldRoundedSystemFont(17), C.ink)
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
  const phase = skyPhase(wx)
  const code = wx ? wx.code : 0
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
  drawSky(p, W, H, area, phase, code)
  const hill = area - (small ? 34 : 32)
  p.fill(`M0 ${hill} Q${W * 0.25} ${hill - 16} ${W * 0.55} ${hill - 1} Q${W * 0.8} ${hill + 8} ${W} ${hill - 10} L${W} ${H} L0 ${H} Z`, SKY[phase].hill)
  if (large) p.rect(0, area, W, H - area, '#121917')
  const arc = (from, to) => {
    let d = ''
    for (let i = 0; i <= 60; i++) {
      const [x, y] = spot(from + ((to - from) * i) / 60)
      d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)} `
    }
    return d
  }
  const track = mix(SKY[phase].top, '#FFFFFF', 0.26)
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
    p.dot(x, y, r + 3, mix(SKY[phase].top, SKY[phase].bottom, y / area))
    p.dot(x, y, r, d.c, d.past ? 0.6 : 1)
  }
  const [sx, sy] = spot(here)
  const sun = phase === 'night' ? '#E7ECE5' : phase === 'dusk' ? '#F0A066' : '#F2CF73'
  p.dot(sx, sy, small ? 15 : 19, sun, 0.22)
  p.dot(sx, sy, small ? 9 : 12, sun)
  if (phase === 'night') for (const [dx, dy, r] of [[-3, -3, 2.4], [4, 2, 1.8], [-1, 5, 1.4]]) p.dot(sx + dx, sy + dy, r, '#C3CCC6')
  w.backgroundImage = ctx.getImage()

  const next = nextUp(data)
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
      const from = Math.round(H * (large ? 0.6 : 0.3))
      for (let y = from; y < H; y += 1) p.rect(0, y, W, 1, '#0A0F0D', 0.84 * Math.min(1, ((y - from) / (H - from)) * 1.45))
    }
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
  w.addSpacer()
  headline(w, small ? F.small : Font.boldRoundedSystemFont(large ? 20 : 17))
  w.addSpacer(small ? 1 : 3)
  if (small) text(w, next.live ? next.label : next.big, F.title, C.ink).minimumScaleFactor = 0.65
  else upcoming(w)
}

const PICTURES = { haus: houseWidget, bogen: arcWidget, foto: photoWidget }

// ───────── Widget bauen ─────────

async function build() {
  const w = new ListWidget()
  // Farbverlauf nur ohne Bild: In Scriptable liegt er über `backgroundImage` und verdeckt es (Screenshot Jonathan 27.12.2026)
  const gradient = () => {
    const g = new LinearGradient()
    g.colors = [C.bgTop, C.bgBottom]
    g.locations = [0, 1]
    w.backgroundGradient = g
  }
  if (!view) gradient()
  w.url = APP
  w.setPadding(small ? 13 : 14, 14, 12, 14)

  const res = await load()
  if (res.error) {
    if (view) gradient()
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

  if (small) {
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

  if (large) {
    const card = w.addStack()
    card.layoutVertically()
    card.backgroundColor = C.card
    card.cornerRadius = 16
    card.setPadding(12, 12, 12, 12)
    const inner = vstack(card, 1)
    focusCard(inner, data, focus)
    card.addSpacer()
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
  card.layoutVertically()
  card.backgroundColor = C.card
  card.cornerRadius = 16
  card.setPadding(10, 11, 10, 11)
  card.size = new Size(150, 0)
  focusCard(card, data, focus)
  card.addSpacer()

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
