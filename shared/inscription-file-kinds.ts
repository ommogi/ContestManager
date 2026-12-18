// shared/inscription-file-kinds.ts
// The kinds of file an organization can ask for in a «Archivo» question.
//
// The builder used to take the HTML `accept` attribute as free text
// (`image/*,.pdf`), which organizers could not be expected to write. It now
// offers these four kinds as toggles and stores the matching `accept` string,
// so the public form, the file picker and the server's sniffer
// (server/utils/inscription-uploads.ts → matchesAccept) keep working on the
// same field they always read.
//
// Images are WebP only, by decision: one compact, modern format instead of the
// whole `image/*` family.

export type FileKind = 'pdf' | 'audio' | 'video' | 'image'

export interface FileKindDefinition {
  kind: FileKind
  label: string
  /** The `accept` token this kind contributes. */
  accept: string
  /** Formats shown to organizers and participants. */
  formats: string
  /** Older `accept` tokens that mean the same thing. */
  aliases: readonly string[]
}

export const FILE_KINDS: readonly FileKindDefinition[] = [
  { kind: 'pdf', label: 'PDF', accept: 'application/pdf', formats: 'PDF', aliases: ['.pdf', 'application/pdf'] },
  { kind: 'audio', label: 'Audio', accept: 'audio/*', formats: 'MP3, WAV, M4A, OGG, FLAC', aliases: ['audio/*', 'audio/mpeg', '.mp3'] },
  { kind: 'video', label: 'Vídeo', accept: 'video/*', formats: 'MP4, MOV, WebM', aliases: ['video/*', 'video/mp4', '.mp4'] },
  { kind: 'image', label: 'Imagen', accept: 'image/webp', formats: 'WebP', aliases: ['image/webp', '.webp'] },
] as const

/** What a new «Archivo» question accepts until the organization changes it. */
export const DEFAULT_FILE_ACCEPT = 'application/pdf'

function tokens(accept: string | null | undefined): string[] {
  return (accept ?? '').split(',').map(t => t.trim().toLowerCase()).filter(Boolean)
}

/** Split a stored `accept` into the kinds it covers and anything outside the catalogue. */
export function acceptToKinds(accept: string | null | undefined): { kinds: FileKind[]; unknown: string[] } {
  const kinds = new Set<FileKind>()
  const unknown: string[] = []
  for (const token of tokens(accept)) {
    const def = FILE_KINDS.find(k => k.aliases.includes(token))
    if (def) kinds.add(def.kind)
    else unknown.push(token)
  }
  return { kinds: FILE_KINDS.filter(k => kinds.has(k.kind)).map(k => k.kind), unknown }
}

/** The `accept` string for a set of kinds, always in catalogue order. */
export function kindsToAccept(kinds: readonly FileKind[]): string {
  return FILE_KINDS.filter(k => kinds.includes(k.kind)).map(k => k.accept).join(',')
}

/**
 * Human wording of an `accept` string: «PDF, Audio (MP3, WAV, M4A, OGG, FLAC)».
 * Tokens outside the catalogue are listed as they are, so an older field still
 * tells the participant what it takes. Empty means any file.
 */
export function describeAccept(accept: string | null | undefined): string {
  const { kinds, unknown } = acceptToKinds(accept)
  const parts = FILE_KINDS
    .filter(k => kinds.includes(k.kind))
    .map(k => (k.kind === 'pdf' ? 'PDF' : `${k.label} (${k.formats})`))
  return [...parts, ...unknown].join(', ')
}
