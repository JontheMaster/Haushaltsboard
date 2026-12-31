// Sport: Teams, denen man folgen kann, und kurze Vereinsnamen. Eigene kleine Datei, damit die Function `widget` nicht alle Quellen mitnimmt.

/** Wem man folgen kann; Reihenfolge = Vorrang, wenn mehrere Spiele zugleich laufen */
export const FOLLOW_KEYS = ['fb-de', 'hb-de', 'eh-de', 'fb-bayern', 'bb-de', 'bb-nuernberg', 'bb-bayreuth', 'fb-cl-de', 'turnier'] as const
export type FollowKey = (typeof FOLLOW_KEYS)[number]

/** ProA: die Vereinsnamen mit Sponsor sind für die Kachel zu lang, dort steht die Stadt */
const PROA_CITY: Record<string, string> = {
  '421': 'Gießen',
  '425': 'Bayreuth',
  '432': 'Tübingen',
  '435': 'Artland',
  '436': 'Bochum',
  '439': 'Bremerhaven',
  '444': 'Essen',
  '446': 'Crailsheim',
  '447': 'Nürnberg',
  '475': 'Paderborn',
  '477': 'Göttingen',
  '488': 'Heidelberg',
  '527': 'Kirchheim',
  '537': 'Ulm',
  '556': 'Köln',
  '557': 'Karlsruhe',
  '569': 'Koblenz',
  '570': 'Börde',
}
export const teamName = (g: { source: string }, t: { id: string; name: string }) => (g.source === 'proa' ? (PROA_CITY[t.id] ?? t.name) : t.name)
