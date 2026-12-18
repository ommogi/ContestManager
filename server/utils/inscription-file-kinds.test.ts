import { describe, it, expect } from 'vitest'
import { acceptToKinds, kindsToAccept, describeAccept, DEFAULT_FILE_ACCEPT } from '../../shared/inscription-file-kinds'

// The builder stores these strings in `accept`, and the server's sniffer reads
// them back (matchesAccept). The mapping has to round-trip and has to keep
// understanding what the old free-text input produced.
describe('acceptToKinds', () => {
  it('reads the strings the toggles produce', () => {
    expect(acceptToKinds('application/pdf,audio/*')).toEqual({ kinds: ['pdf', 'audio'], unknown: [] })
    expect(acceptToKinds('video/*,image/webp')).toEqual({ kinds: ['video', 'image'], unknown: [] })
  })

  it('understands the older free-text tokens', () => {
    expect(acceptToKinds('.pdf')).toEqual({ kinds: ['pdf'], unknown: [] })
    expect(acceptToKinds('.mp3, video/mp4 ,.webp')).toEqual({ kinds: ['audio', 'video', 'image'], unknown: [] })
  })

  it('keeps what is outside the catalogue apart', () => {
    expect(acceptToKinds('image/*,.docx,.pdf')).toEqual({ kinds: ['pdf'], unknown: ['image/*', '.docx'] })
  })

  it('treats empty as no kinds', () => {
    expect(acceptToKinds('')).toEqual({ kinds: [], unknown: [] })
    expect(acceptToKinds(undefined)).toEqual({ kinds: [], unknown: [] })
  })
})

describe('kindsToAccept', () => {
  it('writes the kinds in catalogue order', () => {
    expect(kindsToAccept(['image', 'pdf'])).toBe('application/pdf,image/webp')
    expect(kindsToAccept(['audio', 'video'])).toBe('audio/*,video/*')
  })

  it('round-trips through acceptToKinds', () => {
    const accept = kindsToAccept(['pdf', 'audio', 'video', 'image'])
    expect(kindsToAccept(acceptToKinds(accept).kinds)).toBe(accept)
  })

  it('defaults new questions to PDF', () => {
    expect(acceptToKinds(DEFAULT_FILE_ACCEPT).kinds).toEqual(['pdf'])
  })
})

describe('describeAccept', () => {
  it('names the formats of each kind', () => {
    expect(describeAccept('application/pdf,audio/*')).toBe('PDF, Audio (MP3, WAV, M4A, OGG, FLAC)')
    expect(describeAccept('image/webp')).toBe('Imagen (WebP)')
  })

  it('lists unknown tokens as they are', () => {
    expect(describeAccept('.pdf,.docx')).toBe('PDF, .docx')
  })
})
