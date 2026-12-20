// Filme/Serien: wo läuft ein Titel, und ihn am Fernseher öffnen (genutzt von `movies` und `alexa`).
// Angebote mit direkten Anbieter-Links kommen (inoffiziell) von JustWatch, 6 Std in movies.offers gemerkt.
// Am Fernseher öffnet der Launcher den Link in der App des Dienstes (Befehl watch_title, docs/fernseher-steuerung.md).
// deno-lint-ignore-file no-explicit-any

type Db = any
type Kind = 'movie' | 'tv'
type Provider = { id: number; name: string; logo: string | null }
type Providers = { flatrate?: Provider[]; rent?: Provider[]; buy?: Provider[]; link?: string }

export type Offer = { provider: string; service: string; kind: 'flatrate' | 'rent' | 'buy'; price?: number; url: string | null }

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; Haushaltsboard/1.0; privates Haushalts-Dashboard)' }
const OFFERS_MAX_AGE_MS = 6 * 3600_000
export const DEFAULT_SERVICES = ['Netflix', 'Amazon Prime Video', 'Disney Plus', 'Joyn', 'ARD Mediathek', 'ZDF']
export const DEFAULT_RENT = ['Amazon Video', 'YouTube']

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Name des Dienstes ohne Variante („Netflix Standard with Ads“ → „netflix“) */
export const serviceKey = (s: string) =>
  norm(s)
    .replace(/\b(plus|with ads|mit werbung|basic|standard)\b/g, '')
    .replace(/\s+/g, '')

const PROVIDERS: [RegExp, string][] = [
  [/^netflix/, 'netflix'],
  [/^amazonprime/, 'prime'],
  [/^disneyplus/, 'disney'],
  [/^joynde/, 'joyn'],
  [/^(daserstemediathek|ardplus|ardmediathek)$/, 'ard'],
  [/^zdf$/, 'zdf'],
  [/^youtube/, 'youtube'],
  [/^amazon$/, 'amazon'],
]

export function providerKey(technical: string, kind: Offer['kind']): string {
  const key = PROVIDERS.find(([re]) => re.test(technical))?.[1] ?? technical
  return key === 'amazon' ? `amazon_${kind}` : key
}

/** Tracking-Zusätze aus Anbieter-Links entfernen (der Link selbst bleibt direkt beim Anbieter) */
function cleanUrl(url: string | null): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    // Prime Video / Amazon: Format, das die Fernseh-App versteht (Wunsch Launcher 24.10.2026)
    const gti = u.searchParams.get('gti') ?? url.match(/amzn1\.dv\.gti\.[0-9a-f-]+/i)?.[0]
    if (/amazon\.|primevideo\./.test(u.hostname) && gti) return `https://app.primevideo.com/detail?gti=${gti}`
    for (const k of [...u.searchParams.keys()]) if (/^(at|ct|itscg|itsct|tag|ref|utm_.*)$/i.test(k)) u.searchParams.delete(k)
    return u.toString()
  } catch {
    return url
  }
}

/** Alle Angebote in Deutschland (ohne DVD/Blu-ray), pro Anbieter und Art das günstigste; null = bei JustWatch nicht gefunden */
async function offersFor(kind: Kind, tmdbId: number, title: string): Promise<Offer[] | null> {
  const query = `query($q:String!){popularTitles(country:DE,first:6,filter:{searchQuery:$q}){edges{node{objectType content(country:DE,language:"de"){externalIds{tmdbId}} offers(country:DE,platform:WEB,filter:{monetizationTypes:[FLATRATE,FREE,ADS,RENT,BUY]}){monetizationType retailPriceValue presentationType standardWebURL package{clearName technicalName}}}}}}`
  const resp = await fetch('https://apis.justwatch.com/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...UA },
    body: JSON.stringify({ query, variables: { q: title } }),
    signal: AbortSignal.timeout(8_000),
  })
  if (!resp.ok) return null
  const data = await resp.json()
  const type = kind === 'tv' ? 'SHOW' : 'MOVIE'
  const node = (data?.data?.popularTitles?.edges ?? [])
    .map((e: any) => e.node)
    .find((n: any) => n?.objectType === type && String(n?.content?.externalIds?.tmdbId) === String(tmdbId))
  if (!node) return null
  const best = new Map<string, Offer>()
  for (const o of node.offers ?? []) {
    if (['DVD', 'BLURAY'].includes(o.presentationType) || !o.package?.technicalName) continue
    const k: Offer['kind'] = o.monetizationType === 'RENT' ? 'rent' : o.monetizationType === 'BUY' ? 'buy' : 'flatrate'
    const price = Number(o.retailPriceValue) || undefined
    const offer: Offer = { provider: providerKey(o.package.technicalName, k), service: o.package.clearName, kind: k, url: cleanUrl(o.standardWebURL ?? null) }
    if (k !== 'flatrate') offer.price = price
    const id = `${offer.provider}|${k}`
    const cur = best.get(id)
    if (!cur || (k !== 'flatrate' && (offer.price ?? Infinity) < (cur.price ?? Infinity))) best.set(id, offer)
  }
  return [...best.values()]
}

export type TitleRow = {
  id: string
  kind: Kind
  tmdb_id: number | null
  title: string
  original_title: string | null
  year: number | null
  poster_path: string | null
  providers: Providers | null
  offers: Offer[] | null
  offers_checked_at: string | null
}
export const TITLE_COLUMNS = 'id, kind, tmdb_id, title, original_title, year, poster_path, providers, offers, offers_checked_at'

/**
 * Angebote eines Titels in unserer Reihenfolge: bevorzugter Dienst (z. B. beim Filmabend gewählt), dann die eigenen Abos
 * wie in den Einstellungen, dann Leihen/Kaufen bei den gewählten Leih-Diensten nach Preis.
 */
export async function rankedOffers(db: Db, m: TitleRow, prefer: string | null = null): Promise<Offer[]> {
  let offers = m.offers ?? null
  const stale = !m.offers_checked_at || Date.now() - Date.parse(m.offers_checked_at) > OFFERS_MAX_AGE_MS
  if (stale && m.tmdb_id) {
    const fresh = await offersFor(m.kind, m.tmdb_id, m.title)
      .then((r) => (r === null && m.original_title && m.original_title !== m.title ? offersFor(m.kind, m.tmdb_id!, m.original_title) : r))
      .catch(() => null)
    if (fresh) offers = fresh
    await db.from('movies').update({ offers, offers_checked_at: new Date().toISOString() }).eq('id', m.id)
  }
  // JustWatch nicht erreichbar: Abo-Dienste aus TMDB, ohne Link (der Launcher öffnet dann nur die App)
  if (!offers?.length) {
    offers = (m.providers?.flatrate ?? []).map((p) => ({
      provider: providerKey(serviceKey(p.name), 'flatrate'),
      service: p.name,
      kind: 'flatrate' as const,
      url: null,
    }))
  }

  const { data: mod } = await db.from('modules').select('config').eq('id', 'filme').maybeSingle()
  const config = (mod?.config ?? {}) as { services?: string[]; rent_services?: string[] }
  const services = config.services ?? DEFAULT_SERVICES
  const rentServices = config.rent_services ?? DEFAULT_RENT
  const order = [...(prefer ? [prefer] : []), ...services.filter((s) => s !== prefer)]
  const result: Offer[] = []
  const seen = new Set<string>()
  const push = (o: Offer, service: string) => {
    if (seen.has(`${o.provider}|${o.kind}`)) return
    seen.add(`${o.provider}|${o.kind}`)
    result.push({ ...o, service })
  }
  for (const s of order) {
    for (const o of offers.filter((x) => x.kind === 'flatrate' && serviceKey(x.service).startsWith(serviceKey(s)))) push(o, s)
  }
  for (const kind of ['rent', 'buy'] as const) {
    offers
      .filter((x) => x.kind === kind && rentServices.some((s) => norm(x.service) === norm(s)))
      .sort((a, b) => (a.price ?? 0) - (b.price ?? 0))
      .forEach((o) => push(o, o.service))
  }
  return result
}

const euro = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })

export type PlayResult = { ok: boolean; message: string; command_id?: string; service?: string; title?: string }

/**
 * Film oder Serie am Fernseher öffnen (Befehl watch_title). Nur über eigene Abos; was es nur zum Leihen gibt,
 * startet der Fernseher nicht von selbst (dort müsste man bezahlen). Serien: mode next_episode, die App weiß die Folge.
 */
export async function playOnTv(db: Db, movieId: string, source: 'app' | 'alexa', prefer: string | null = null): Promise<PlayResult> {
  const { data: tv } = await db.from('modules').select('enabled').eq('id', 'fernseher').maybeSingle()
  if (!tv?.enabled) return { ok: false, message: 'Die Fernseher-Steuerung ist ausgeschaltet.' }
  const { data: m } = await db.from('movies').select(TITLE_COLUMNS).eq('id', movieId).maybeSingle()
  if (!m) return { ok: false, message: 'Titel nicht gefunden.' }
  const offers = await rankedOffers(db, m as TitleRow, prefer)
  const flat = offers.find((o) => o.kind === 'flatrate')
  if (!flat) {
    const rent = offers.find((o) => o.kind === 'rent')
    return {
      ok: false,
      title: m.title,
      message: rent
        ? `${m.title} gibt es nur zum Leihen bei ${rent.service}${rent.price ? ` (${euro(rent.price)})` : ''}. Das startet der Fernseher nicht von selbst.`
        : `${m.title} läuft gerade bei keinem eurer Dienste.`,
    }
  }
  const payload = {
    provider: flat.provider,
    service: flat.service,
    url: flat.url,
    title: m.title,
    kind: m.kind === 'tv' ? 'show' : 'movie',
    tmdb_id: m.tmdb_id,
    mode: m.kind === 'tv' ? 'next_episode' : 'play',
  }
  const { data, error } = await db.rpc('tv_request', { p_type: 'watch_title', p_source: source, p_payload: payload })
  if (error) {
    console.error(error)
    return { ok: false, message: 'Den Fernseher konnte ich gerade nicht erreichen.' }
  }
  return { ok: true, command_id: data as string, service: flat.service, title: m.title, message: `${m.title} startet bei ${flat.service}` }
}
