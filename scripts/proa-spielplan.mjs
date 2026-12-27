// Spielplan der ProA (Nürnberg, Bayreuth) für eine ganze Saison als SQL ausgeben, einmal pro Saison am eigenen Rechner:
//   node scripts/proa-spielplan.mjs > /tmp/proa.sql   → per MCP bzw. SQL-Editor ausführen
// Nötig, weil die Hauptseite der Liga den Supabase-Server ablehnt; laufende Spiele, Verlegungen und Play-offs holt die
// Function `sport` selbst von der offenen Live-Seite. Bestehende Spiele werden nicht überschrieben.
import { parseProaPlan, proaStream } from '../supabase/functions/_shared/sport.ts'

const res = await fetch('https://www.2basketballbundesliga.de/spielplan/', { headers: { 'User-Agent': 'Mozilla/5.0' } })
if (!res.ok) throw new Error(`Spielplan: ${res.status}`)
const games = parseProaPlan(await res.text()).filter((g) => Date.parse(g.start_at) > Date.now() - 10 * 86_400_000)
if (!games.length) throw new Error('Keine Spiele gefunden, Aufbau der Seite geändert?')
const text = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replaceAll("'", "''")}'`)
const rows = games.map((g) => {
  const ended = g.status === 'post' ? new Date(Date.parse(g.start_at) + 2 * 3600_000).toISOString() : null
  return `(${[g.id, g.source, g.league, g.sport, g.comp, g.start_at].map(text).join(', ')}, ${g.time_known}, array[${g.follows.map(text).join(', ')}], ${text(JSON.stringify(g.home))}, ${text(JSON.stringify(g.away))}, ${g.home_score}, ${g.away_score}, ${text(g.status)}, ${text(JSON.stringify(g.details))}, array['sporteurope'], true, ${text(proaStream(g.home.id))}, ${text(ended)})`
})
console.log(`insert into public.sport_games (id, source, league, sport, comp, start_at, time_known, follows, home, away, home_score, away_score, status, details, broadcasts, tv_known, stream_url, ended_at)
values
${rows.join(',\n')}
on conflict (id) do nothing;`)
