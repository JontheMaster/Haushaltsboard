import { ImagePlus, Save, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Choice } from '../../components/Choice'
import { Icon } from '../../components/Icon'
import { PageHeader } from '../../components/PageHeader'
import { useMembers } from '../../lib/members'
import { useImageUrl } from '../meals/recipeStore'
import { COLORS, toLines, type SmoothieColor } from './logic'
import { deleteSmoothie, saveSmoothie, type Smoothie } from './smoothieStore'

const AREA = 'rounded-md border border-line bg-surface-sunken px-4 py-3 text-body text-ink placeholder:text-ink-muted focus-visible:focus-ring'

/** Smoothie eintragen oder ändern */
export function SmoothieEditor({
  smoothie,
  onBack,
  onSaved,
  onDeleted,
}: {
  smoothie?: Smoothie
  onBack: () => void
  onSaved: (id: string) => void
  onDeleted: () => void
}) {
  const { me } = useMembers()
  const [title, setTitle] = useState(smoothie?.title ?? '')
  const [color, setColor] = useState<SmoothieColor>(smoothie?.color ?? 'beere')
  const [ingredients, setIngredients] = useState(smoothie?.ingredients.join('\n') ?? '')
  const [steps, setSteps] = useState(smoothie?.steps.join('\n') ?? '')
  const [tip, setTip] = useState(smoothie?.tip ?? '')
  // undefined = Bild bleibt, null = Bild entfernen, Blob = neues Bild
  const [image, setImage] = useState<Blob | null | undefined>(undefined)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const saved = useImageUrl(smoothie?.thumb_path)
  useEffect(() => {
    if (!image) return setPreview(null)
    const u = URL.createObjectURL(image)
    setPreview(u)
    return () => URL.revokeObjectURL(u)
  }, [image])
  const shown = image === undefined ? saved : preview

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!title.trim()) return setError('Gib dem Smoothie einen Namen.')
    setBusy(true)
    setError(null)
    const id = await saveSmoothie(
      { title: title.trim(), color, ingredients: toLines(ingredients), steps: toLines(steps, true), tip: tip.trim() || null },
      { old: smoothie, image, by: me.id },
    )
    setBusy(false)
    if (!id) return setError('Speichern hat nicht geklappt. Prüf die Verbindung und probier es noch mal.')
    onSaved(id)
  }

  async function remove() {
    if (!smoothie) return
    if (!confirm) return setConfirm(true)
    setBusy(true)
    if (await deleteSmoothie(smoothie)) return onDeleted()
    setBusy(false)
    setError('Löschen hat nicht geklappt. Probier es noch mal.')
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <PageHeader title={smoothie ? 'Smoothie bearbeiten' : 'Neuer Smoothie'} onBack={onBack} />
      <div className="flex items-center gap-3">
        <button type="button" className="hb-recipe-img hb-recipe-pick" onClick={() => file.current?.click()} aria-label={shown ? 'Bild ändern' : 'Bild wählen'}>
          {shown ? <img src={shown} alt="" /> : <Icon icon={ImagePlus} size={28} />}
        </button>
        {shown && (
          <Button variant="ghost" icon={<Icon icon={X} size={18} />} onClick={() => setImage(null)}>
            Bild entfernen
          </Button>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) setImage(f)
          }}
        />
      </div>
      <label className="flex flex-col gap-2">
        <span className="text-label text-ink">Name</span>
        <input className="hb-input" value={title} maxLength={80} placeholder="z. B. Mango-Frappé" onChange={(e) => setTitle(e.target.value)} />
      </label>
      <Choice<SmoothieColor>
        label="Farbe"
        options={COLORS.map((c) => ({
          value: c.id,
          label: (
            <span className={`inline-flex items-center gap-2 hb-smoothie-${c.id}`}>
              <span className="hb-smoothie-dot" />
              {c.label}
            </span>
          ),
        }))}
        isSelected={(v) => v === color}
        onSelect={setColor}
      />
      <label className="flex flex-col gap-2">
        <span className="text-label text-ink">Zutaten, eine pro Zeile</span>
        <textarea
          className={AREA}
          rows={6}
          value={ingredients}
          placeholder={'1 Banane\n250 ml Milch\n2 EL Joghurt'}
          onChange={(e) => setIngredients(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-2">
        <span className="text-label text-ink">So geht’s, ein Schritt pro Zeile</span>
        <textarea className={AREA} rows={5} value={steps} placeholder={'Banane schälen.\nAlles fein pürieren.'} onChange={(e) => setSteps(e.target.value)} />
      </label>
      <label className="flex flex-col gap-2">
        <span className="text-label text-ink">Tipp (optional)</span>
        <textarea className={AREA} rows={3} maxLength={1000} value={tip} onChange={(e) => setTip(e.target.value)} />
      </label>
      {error && (
        <p role="alert" className="rounded-md bg-urgent-soft px-4 py-3 text-label text-urgent">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <Button type="submit" variant="primary" size="lg" disabled={busy} icon={<Icon icon={Save} size={22} />}>
          {busy ? 'Speichert …' : 'Speichern'}
        </Button>
        {smoothie && (
          <Button variant="ghost" className="hb-btn-danger" disabled={busy} onClick={remove} icon={<Icon icon={Trash2} size={18} />}>
            {confirm ? 'Wirklich löschen? Nochmal tippen' : 'Smoothie löschen'}
          </Button>
        )}
      </div>
    </form>
  )
}
