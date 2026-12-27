import { ListMusic } from 'lucide-react'
import { useState } from 'react'
import { Icon } from '../../components/Icon'

/** Bild einer Playlist oder eines Lieds; lädt es nicht, steht ein Symbol da */
export function Cover({ image }: { image: string | null }) {
  const [broken, setBroken] = useState<string | null>(null)
  return image && broken !== image ? (
    <img className="hb-music-cover" src={image} alt="" loading="lazy" onError={() => setBroken(image)} />
  ) : (
    <span className="hb-music-cover is-empty">
      <Icon icon={ListMusic} size={20} />
    </span>
  )
}
