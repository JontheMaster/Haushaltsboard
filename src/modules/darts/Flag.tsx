import { useEffect, useState } from 'react'

// Nationalflaggen (Wunsch Jonathan 15.12.2026) als SVG aus flag-icons (MIT), keine Emoji.
// Jede Flagge wird erst geladen, wenn sie gebraucht wird (eigene kleine Datei pro Land).
const FILES = import.meta.glob<string>('../../../node_modules/flag-icons/flags/4x3/*.svg', { query: '?url', import: 'default' })
const loaders = new Map(Object.entries(FILES).map(([path, load]) => [path.match(/([a-z-]+)\.svg$/)![1], load]))
const cache = new Map<string, string>()

export function Flag({ code }: { code: string | undefined }) {
  const [url, setUrl] = useState(() => (code ? cache.get(code) : undefined))
  useEffect(() => {
    if (!code || cache.has(code)) return setUrl(code ? cache.get(code) : undefined)
    let live = true
    loaders
      .get(code)?.()
      .then((u) => {
        cache.set(code, u)
        if (live) setUrl(u)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [code])
  if (!code) return <span className="hb-flag is-empty" aria-hidden="true" />
  return <span className="hb-flag" aria-hidden="true" style={url ? { backgroundImage: `url("${url}")` } : undefined} />
}
