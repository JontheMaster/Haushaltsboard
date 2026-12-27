import { describe, expect, it } from 'vitest'
import { findDevice, musicConfig, speakerFor } from '../../../supabase/functions/_shared/spotifyConfig.ts'
import { shortSpeaker } from './musicStore'

const spot = { name: 'Wohnbereich Echo Spot', label: 'Wohnzimmer' }
const dot = { name: 'Schlafzimmer Echo Dot', label: 'Schlafzimmer' }
const both = { name: 'Überall', label: 'Beide' }

describe('Lautsprecher', () => {
  it('ohne Angabe der Standard, sonst der gesagte Ort', () => {
    expect(speakerFor([spot, dot, both], '')).toBe(spot)
    expect(speakerFor([spot, dot, both], 'Schlafzimmer')).toBe(dot)
    expect(speakerFor([spot, dot, both], 'Wohnbereich')).toBe(spot)
    expect(speakerFor([spot, both], 'Überall')).toBe(both)
    expect(speakerFor([spot, both], 'beiden')).toBe(both)
    expect(speakerFor([spot, both], 'Schlafzimmer')).toBeNull()
    expect(speakerFor([], '')).toBeNull()
  })
  it('sucht das Gerät nach Namen und lässt gesperrte aus', () => {
    const d = (name: string, extra = {}) => ({ id: 'x', name, type: 'Speaker', ...extra })
    expect(findDevice([d('Fernseher'), d('Überall')], 'überall')?.name).toBe('Überall')
    expect(findDevice([d('Überall', { is_restricted: true })], 'Überall')).toBeNull()
    expect(findDevice([d('Überall', { id: null })], 'Überall')).toBeNull()
  })
  it('kürzt Echo-Namen', () => {
    expect(shortSpeaker('Wohnbereich Echo Spot')).toBe('Wohnbereich')
    expect(shortSpeaker('Schlafzimmer Echo Dot')).toBe('Schlafzimmer')
    expect(shortSpeaker('Überall')).toBe('Überall')
    expect(shortSpeaker('Echo Dot')).toBe('Echo Dot')
  })
})

describe('Einstellungen', () => {
  it('leere oder kaputte Einstellungen geben Standardwerte', () => {
    expect(musicConfig({})).toMatchObject({ playlists: [], ours: null, speakers: [], shuffle: true })
    expect(musicConfig(null).shuffle).toBe(true)
    expect(musicConfig({ shuffle: false }).shuffle).toBe(false)
  })
})
