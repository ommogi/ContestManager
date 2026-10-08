<script setup lang="ts">
// Side panel with everything one participant submitted: their core data, the
// answers to the organization's own questions and the files they attached.
import { computed } from 'vue'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Download, Eye, Loader2, Paperclip } from 'lucide-vue-next'
import type { FormFileReference } from '~~/shared/inscription-form'
import {
  fileIcon, fileReferences, formatBytes, hasAnswer, isCoreField, isFileField, isUrl,
  type ParticipantFormResponses,
} from '@/composables/useFormResponses'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  participant: any | null
  categoryName?: string
  responses?: ParticipantFormResponses
  loading?: boolean
  openingPath?: string | null
}>()

const emit = defineEmits<{
  openFile: [participantId: string, file: FormFileReference, mode: 'view' | 'download']
}>()

const fullName = computed(() => {
  const p = props.participant
  if (!p) return ''
  return (p.name || `${p.first_name ?? ''} ${p.last_name ?? ''}`).trim()
})

// Core data: from the resolved answers when the participant used a form,
// otherwise straight from the participant row (CSV imports, manual adds).
const coreRows = computed(() => {
  const fields = props.responses?.fields.filter(f => isCoreField(f) && hasAnswer(f)) ?? []
  if (fields.length) return fields.map(f => ({ label: f.label, value: f.displayValue }))
  const p = props.participant
  if (!p) return []
  return [
    { label: 'Email', value: p.email },
    { label: 'Teléfono', value: p.phone },
    { label: 'Documento', value: p.dni },
    { label: 'País', value: p.country },
    { label: 'Fecha de nacimiento', value: p.birthdate ? new Date(p.birthdate).toLocaleDateString('es-ES') : '' },
  ].filter(r => r.value)
})

const answerFields = computed(() =>
  props.responses?.fields.filter(f => !isCoreField(f) && !isFileField(f)) ?? []
)

const fileGroups = computed(() =>
  (props.responses?.fields.filter(f => !isCoreField(f) && isFileField(f)) ?? [])
    .map(f => ({ label: f.label, files: fileReferences(f) }))
)

const fileCount = computed(() => fileGroups.value.reduce((n, g) => n + g.files.length, 0))

function fmtDate(d?: string | null) {
  if (!d) return ''
  return new Date(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent side="right" class="w-full sm:max-w-lg p-0 flex flex-col gap-0">
      <SheetHeader class="px-6 pt-6 pb-4 border-b text-left">
        <SheetTitle class="text-lg font-semibold pr-8">{{ fullName || 'Inscripción' }}</SheetTitle>
        <SheetDescription class="text-sm">
          <span v-if="categoryName">{{ categoryName }}</span>
          <span v-if="categoryName && participant?.created_at"> · </span>
          <span v-if="participant?.created_at">Inscrito el {{ fmtDate(participant.created_at) }}</span>
        </SheetDescription>
      </SheetHeader>

      <div class="flex-1 overflow-y-auto px-6 py-5 space-y-8">
        <!-- Core data -->
        <section v-if="coreRows.length">
          <h3 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">Datos</h3>
          <dl class="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            <template v-for="row in coreRows" :key="row.label">
              <dt class="text-muted-foreground">{{ row.label }}</dt>
              <dd class="break-words">{{ row.value }}</dd>
            </template>
          </dl>
        </section>

        <div v-if="loading" class="space-y-3">
          <Skeleton class="h-4 w-1/3" />
          <Skeleton class="h-4 w-full" />
          <Skeleton class="h-4 w-2/3" />
        </div>

        <template v-else-if="responses">
          <!-- Answers -->
          <section v-if="answerFields.length">
            <h3 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">Respuestas</h3>
            <dl class="space-y-4 text-sm">
              <div v-for="f in answerFields" :key="f.id">
                <dt class="text-muted-foreground mb-0.5">{{ f.label }}</dt>
                <dd v-if="!hasAnswer(f)" class="text-muted-foreground/70 italic">Sin respuesta</dd>
                <dd v-else-if="isUrl(f.displayValue)">
                  <a :href="f.displayValue.trim()" target="_blank" rel="noopener noreferrer" class="underline underline-offset-4 break-all">{{ f.displayValue }}</a>
                </dd>
                <dd v-else class="whitespace-pre-wrap break-words">{{ f.displayValue }}</dd>
              </div>
            </dl>
          </section>

          <!-- Files -->
          <section v-if="fileGroups.length">
            <h3 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">
              Archivos <span v-if="fileCount" class="tabular-nums">({{ fileCount }})</span>
            </h3>
            <div class="space-y-4">
              <div v-for="g in fileGroups" :key="g.label">
                <p class="text-sm text-muted-foreground mb-1.5">{{ g.label }}</p>
                <p v-if="!g.files.length" class="text-sm text-muted-foreground/70 italic">Sin archivo</p>
                <ul v-else class="rounded-lg border divide-y">
                  <li v-for="file in g.files" :key="file.path" class="flex items-center gap-3 px-3 py-2.5">
                    <component :is="fileIcon(file.mimeType)" class="w-4 h-4 text-muted-foreground shrink-0" />
                    <div class="flex-1 min-w-0">
                      <p class="text-sm font-medium truncate" :title="file.name">{{ file.name }}</p>
                      <p class="text-xs text-muted-foreground">{{ formatBytes(file.size) }}</p>
                    </div>
                    <Loader2 v-if="openingPath === file.path" class="w-4 h-4 animate-spin text-muted-foreground" />
                    <template v-else>
                      <Button
                        variant="ghost" size="sm" class="h-8 gap-1.5"
                        :aria-label="`Ver ${file.name}`"
                        @click="emit('openFile', responses.participantId, file, 'view')"
                      >
                        <Eye class="w-4 h-4" />
                        <span class="hidden sm:inline">Ver</span>
                      </Button>
                      <Button
                        variant="ghost" size="sm" class="h-8 gap-1.5"
                        :aria-label="`Descargar ${file.name}`"
                        @click="emit('openFile', responses.participantId, file, 'download')"
                      >
                        <Download class="w-4 h-4" />
                        <span class="hidden sm:inline">Descargar</span>
                      </Button>
                    </template>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          <p v-if="!answerFields.length && !fileGroups.length" class="text-sm text-muted-foreground">
            Este inscrito no respondió preguntas adicionales.
          </p>
        </template>

        <div v-else class="rounded-lg border border-dashed px-4 py-6 text-center">
          <Paperclip class="w-5 h-5 mx-auto text-muted-foreground mb-2" />
          <p class="text-sm text-muted-foreground">
            No hay respuestas de formulario para esta inscripción: se añadió a mano o por CSV, o se inscribió antes de publicar el formulario.
          </p>
        </div>
      </div>
    </SheetContent>
  </Sheet>
</template>
