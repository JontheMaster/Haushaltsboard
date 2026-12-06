import { ChevronDown } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

type Props = {
  className?: string
  /**
   * Nur Einträge zeigen, die ganz hineinpassen, darunter „+N weitere“ (antippen klappt auf).
   * Für flache Listen (jedes Kind ein Eintrag). Ohne `fit`: scrollen mit Hinweis „mehr“.
   */
  fit?: boolean
  /**
   * Mit `fit`: passt nicht alles, zuerst kompakter zeigen (Attribut data-dense, Stil per CSS)
   * und erst danach Einträge in „+N weitere“ verstecken.
   */
  dense?: boolean
  children: ReactNode
}

// Platz für den Knopf „+N weitere“
const MORE_PX = 34
// „mehr“ erst ab echtem Überstand (kurze Animationen ragen kurz über den Rand)
const OVERFLOW_PX = 24

/**
 * Senkrechte Liste ohne sichtbaren Balken (Tablet und Handy zeigen keinen).
 * Nie wird ein Eintrag mitten im Wort am Rand abgeschnitten: entweder „+N weitere“ (fit) oder „mehr ▾“.
 */
export function ScrollList({ className = '', fit, dense, children }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  const [hidden, setHidden] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [tick, setTick] = useState(0)
  const fitting = fit && !expanded

  // Größe oder Inhalt ändert sich → neu messen
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let later: ReturnType<typeof setTimeout>
    let frame = 0
    // Überstand immer OHNE den eigenen Hinweis „mehr“ messen: der Hinweis braucht selbst Platz. Zählte er mit,
    // konnte eine Liste knapp an der Grenze endlos kippen (mit Hinweis zu lang, ohne passt es → Hinweis weg → zu lang …).
    // Das legte am alten Wand-Tablet im Besuchsmodus die WebView lahm („render process unresponsive“, 6.12.2026).
    const measure = () => {
      const hint = el.querySelector<HTMLElement>(':scope > .hb-more')
      if (hint) hint.style.display = 'none'
      const over = el.scrollHeight - el.scrollTop - el.clientHeight
      if (hint) hint.style.display = ''
      setMore(over > OVERFLOW_PX)
    }
    // höchstens einmal pro Bild messen (Scrollen und Änderungen kommen oft in Schüben)
    const check = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        measure()
        if (fit) setTick((t) => t + 1)
        // nach Gleit-Animationen (Abhaken, Verschieben) noch einmal nachmessen
        clearTimeout(later)
        later = setTimeout(measure, 500)
      })
    }
    // eigene Knöpfe („mehr“, „+N weitere“, „Weniger“) lösen kein neues Messen aus
    const own = (n: Node) => n instanceof HTMLElement && n.dataset.more === '1'
    const onMutate = (records: MutationRecord[]) => {
      if (records.every((r) => r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every(own))) return
      check()
    }
    check()
    el.addEventListener('scroll', check, { passive: true })
    const ro = new ResizeObserver(check)
    ro.observe(el)
    const mo = new MutationObserver(onMutate)
    mo.observe(el, { childList: true, subtree: true, characterData: true })
    return () => {
      clearTimeout(later)
      cancelAnimationFrame(frame)
      el.removeEventListener('scroll', check)
      ro.disconnect()
      mo.disconnect()
    }
    // fit ändert sich für eine Liste nicht
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // fit: alle Einträge zeigen, messen, was nicht ganz passt, ausblenden
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    // Nur Einträge wieder einblenden, die wir selbst ausgeblendet haben (andere versteckte Elemente,
    // z. B. Hinweise für Screenreader, bleiben unangetastet)
    for (const c of el.querySelectorAll<HTMLElement>(':scope > [data-fit-hidden]')) {
      c.style.display = ''
      delete c.dataset.fitHidden
    }
    delete el.dataset.dense
    const items = ([...el.children] as HTMLElement[]).filter(
      (c) => !c.dataset.more && getComputedStyle(c).display !== 'none',
    )
    if (!fitting) {
      setHidden(0)
      return
    }
    const fits = () => el.scrollHeight <= el.clientHeight + 1
    if (fits()) {
      setHidden(0)
      return
    }
    if (dense) {
      el.dataset.dense = '1'
      if (fits()) {
        setHidden(0)
        return
      }
    }
    const limit = el.clientHeight - MORE_PX
    let count = 0
    for (const c of items) {
      if (count > 0 || c.offsetTop + c.offsetHeight > limit) {
        c.style.display = 'none'
        c.dataset.fitHidden = '1'
        count++
      }
    }
    setHidden(count)
  })
  void tick

  return (
    <div ref={ref} className={`hb-scroll-quiet relative ${fitting ? 'overflow-hidden' : 'overflow-y-auto'} ${className}`}>
      {children}
      {fitting && hidden > 0 && (
        <button type="button" data-more="1" className="hb-more-btn" onClick={() => setExpanded(true)}>
          +{hidden} {hidden === 1 ? 'weiterer' : 'weitere'}
        </button>
      )}
      {fit && expanded && (
        <button type="button" data-more="1" className="hb-more-btn" onClick={() => setExpanded(false)}>
          Weniger
        </button>
      )}
      {!fitting && more && (
        <button
          type="button"
          className="hb-more"
          data-more="1"
          onClick={(e) => {
            e.stopPropagation()
            ref.current?.scrollBy({ top: ref.current.clientHeight * 0.8, behavior: 'smooth' })
          }}
        >
          mehr <Icon icon={ChevronDown} size={14} />
        </button>
      )}
    </div>
  )
}
