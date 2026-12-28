import { Plus, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { supabase } from '../../lib/supabase'

type Channel = { channel_id: string; name: string }

/** YouTube-Kanäle, deren neue Videos der Fernseher vorschlägt (Wunsch Jonathan 28.12.2026, Function `tv-videos`) */
export function ChannelSettings() {
  const [list, setList] = useState<Channel[] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const load = useCallback(async () => {
    const { data } = await supabase.from('tv_channels').select('channel_id, name').order('created_at').order('name')
    if (data) setList(data)
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const add = async () => {
    setBusy(true)
    const { data } = await supabase.functions.invoke<{ ok: boolean; message: string }>('tv-videos', { body: { action: 'add', text } })
    setBusy(false)
    setMessage(data?.message ?? 'Hat nicht geklappt.')
    if (!data?.ok) return
    setText('')
    void load()
  }
  const remove = async (c: Channel) => {
    const { error } = await supabase.from('tv_channels').delete().eq('channel_id', c.channel_id)
    setMessage(error ? 'Hat nicht geklappt.' : `${c.name} ist entfernt.`)
    void load()
  }

  return (
    <section className="hb-tile hb-tile-static gap-3">
      <h3 className="font-semibold text-ink">Neue YouTube-Videos</h3>
      {list?.map((c) => (
        <div key={c.channel_id} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-body text-ink">{c.name}</span>
          <button type="button" className="hb-icon-btn" aria-label={`${c.name} entfernen`} onClick={() => remove(c)}>
            <Icon icon={X} size={18} />
          </button>
        </div>
      ))}
      {list?.length === 0 && <p className="text-label text-ink-muted">Noch kein Kanal.</p>}
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void add()
        }}
      >
        <input
          className="hb-input min-w-0 flex-1"
          placeholder="@Kanal oder Link"
          aria-label="Kanal hinzufügen"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" icon={<Icon icon={Plus} size={18} />} disabled={busy || !text.trim()}>
          {busy ? 'Sucht …' : 'Hinzufügen'}
        </Button>
      </form>
      {message && (
        <p className="text-label text-ink-muted" role="status">
          {message}
        </p>
      )}
      <p className="text-label text-ink-muted">
        Das neueste Video steht 4 Tage auf der Startseite vom Fernseher, oder bis ihr es dort startet. Shorts kommen nicht.
      </p>
    </section>
  )
}
