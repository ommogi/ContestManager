// app/composables/useFormResponses.ts
// The organizer's side of the inscription form: what each participant answered
// and the files they attached.
//
// The answers come already resolved by the server (server/utils/form-responses.ts):
// labels from the schema version each participant answered, core entries read
// from their own columns. This composable only fetches, splits and opens files.

import { ref } from 'vue'
import { toast } from 'vue-sonner'
import { FileText, File, Image, Music, Video } from 'lucide-vue-next'
import { apiClient } from '@/api/apiClient'
import { CORE_FIELD_PREFIX } from '~~/shared/inscription-form-core'
import type { FormFieldType, FormFileReference, FormResponseValue } from '~~/shared/inscription-form'

/** Mirrors ResolvedFormField in server/utils/form-responses.ts. */
export interface ResolvedFormField {
  id: string
  label: string
  type: FormFieldType
  value: FormResponseValue
  displayValue: string
}

/** Mirrors ParticipantFormResponses in server/utils/form-responses.ts. */
export interface ParticipantFormResponses {
  participantId: string
  formSchemaId: string | null
  schemaVersion: number | null
  submittedAt: string | null
  fields: ResolvedFormField[]
}

export function isCoreField(field: Pick<ResolvedFormField, 'id'>): boolean {
  return field.id.startsWith(CORE_FIELD_PREFIX)
}

export function isFileField(field: Pick<ResolvedFormField, 'type'>): boolean {
  return field.type === 'file'
}

export function fileReferences(field: ResolvedFormField): FormFileReference[] {
  if (!isFileField(field) || !Array.isArray(field.value)) return []
  return (field.value as unknown[]).filter(
    (v): v is FormFileReference => !!v && typeof v === 'object' && typeof (v as FormFileReference).path === 'string',
  )
}

export function hasAnswer(field: ResolvedFormField): boolean {
  return isFileField(field) ? fileReferences(field).length > 0 : field.displayValue.trim() !== ''
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

export function fileIcon(mimeType: string) {
  if (mimeType === 'application/pdf' || mimeType.startsWith('text/')) return FileText
  if (mimeType.startsWith('image/')) return Image
  if (mimeType.startsWith('audio/')) return Music
  if (mimeType.startsWith('video/')) return Video
  return File
}

export function isUrl(value: string): boolean {
  return /^https?:\/\/\S+$/i.test(value.trim())
}

/** A five-minute signed link to one attachment; `inline` opens it in place instead of downloading. */
export async function fetchSignedFileUrl(participantId: string, path: string, inline: boolean): Promise<string> {
  const query = new URLSearchParams({ path })
  if (inline) query.set('inline', '1')
  const res = await (apiClient as any)(`/api/participants/${participantId}/form-file?${query}`) as { url: string }
  return res.url
}

export function useFormResponses() {
  const byParticipant = ref<Map<string, ParticipantFormResponses>>(new Map())
  const isLoading = ref(false)
  const loadError = ref<string | null>(null)

  async function fetchContestResponses(contestId: string) {
    isLoading.value = true
    loadError.value = null
    try {
      const res = await (apiClient as any)(`/api/contests/${contestId}/form-responses`) as { participants: ParticipantFormResponses[] }
      byParticipant.value = new Map(res.participants.map(p => [p.participantId, p]))
    } catch (e: any) {
      loadError.value = e?.data?.statusMessage || 'No se pudieron cargar las respuestas'
    } finally {
      isLoading.value = false
    }
  }

  const openingPath = ref<string | null>(null)

  /** Opens an attachment in a new tab ('view') or saves it ('download'). */
  async function openFile(participantId: string, file: FormFileReference, mode: 'view' | 'download') {
    // Open the tab synchronously so the popup blocker treats it as the user's click.
    const tab = mode === 'view' ? window.open('', '_blank') : null
    openingPath.value = file.path
    try {
      const url = await fetchSignedFileUrl(participantId, file.path, mode === 'view')
      if (tab) {
        tab.location.href = url
      } else {
        const a = document.createElement('a')
        a.href = url
        a.download = file.name
        a.click()
      }
    } catch (e: any) {
      tab?.close()
      toast.error(e?.data?.statusMessage === 'File not found' ? 'El archivo ya no está disponible' : 'No se pudo abrir el archivo')
    } finally {
      openingPath.value = null
    }
  }

  return { byParticipant, isLoading, loadError, fetchContestResponses, openFile, openingPath }
}
