<script setup lang="ts">
// One inscription in full, for the organizer: the participant's photo and
// details, every answer to the contest's form, and the files they attached,
// previewed in place (PDF viewer, audio and video players, images).
import { computed, ref } from 'vue'
import { toast } from 'vue-sonner'
import { ArrowLeft, Calendar, Phone, RotateCcw, Trash2, Paperclip } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import FilePreview from '@/components/inscription/FilePreview.vue'
import { apiClient } from '@/api/apiClient'
import { useContestStore } from '@/stores/contest'
import {
  useFormResponses, fileReferences, hasAnswer, isCoreField, isFileField, isUrl,
  type ParticipantFormResponses,
} from '@/composables/useFormResponses'

interface InscriptionDetail {
  participant: Record<string, any>
  category: { id: string; name: string } | null
  contest: { id: string; name: string; slug: string; status: string } | null
  avatarUrl: string | null
  responses: ParticipantFormResponses | null
}

const route = useRoute()
const contestStore = useContestStore()
const slug = computed(() => route.params.slug as string)
const participantId = computed(() => route.params.participantId as string)
const backTo = computed(() => ({
  path: `/contests/${slug.value}/inscriptions`,
  query: typeof route.query.tab === 'string' ? { tab: route.query.tab } : {},
}))

const detail = ref<InscriptionDetail | null>(null)
const pending = ref(true)
const loadError = ref<number | null>(null)

async function load() {
  pending.value = true
  loadError.value = null
  try {
    detail.value = await (apiClient as any)(`/api/participants/${participantId.value}`) as InscriptionDetail
  } catch (e: any) {
    loadError.value = e?.statusCode ?? e?.response?.status ?? 500
  } finally {
    pending.value = false
  }
}
onMounted(load)

const { openFile, openingPath } = useFormResponses()

const p = computed(() => detail.value?.participant ?? null)
const fullName = computed(() => {
  const x = p.value
  if (!x) return ''
  return (x.name || `${x.first_name ?? ''} ${x.last_name ?? ''}`).trim() || 'Sin nombre'
})
const avatarOpen = ref(false)
const initials = computed(() =>
  fullName.value.split(/\s+/).filter(Boolean).map((w: string) => w[0]).join('').toUpperCase().slice(0, 2) || '·'
)
const locked = computed(() => ['active', 'finished', 'cancelled'].includes(detail.value?.contest?.status ?? ''))

const fields = computed(() => detail.value?.responses?.fields ?? [])
const coreRows = computed(() => {
  const core = fields.value.filter(f => isCoreField(f) && hasAnswer(f))
  if (core.length) return core.map(f => ({ label: f.label, value: f.displayValue }))
  const x = p.value
  if (!x) return []
  return [
    { label: 'Nombre', value: x.first_name },
    { label: 'Apellidos', value: x.last_name },
    { label: 'Fecha de nacimiento', value: x.birthdate ? new Date(x.birthdate).toLocaleDateString('es-ES') : '' },
    { label: 'Documento', value: x.dni },
    { label: 'País', value: x.country },
    { label: 'Teléfono', value: x.phone },
    { label: 'Email', value: x.email },
  ].filter(r => r.value)
})
const answerFields = computed(() => fields.value.filter(f => !isCoreField(f) && !isFileField(f)))
const fileFields = computed(() => fields.value.filter(f => !isCoreField(f) && isFileField(f)))
const fileCount = computed(() => fileFields.value.reduce((n, f) => n + fileReferences(f).length, 0))

function fmtDate(d?: string | null) {
  if (!d) return ''
  return new Date(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
}

// ── Actions ─────────────────────────────────────────────────────────────────
const refunding = ref(false)
async function refund() {
  if (!p.value) return
  refunding.value = true
  try {
    const r = await (apiClient as any)(`/api/participants/${p.value.id}/refund`, { method: 'POST', body: {} })
    toast.success(r?.status === 'refunded' ? 'Reembolso completado' : 'Reembolso parcial completado')
    await load()
  } catch (e: any) {
    toast.error(e?.statusMessage || e?.data?.statusMessage || 'Error al reembolsar')
  } finally {
    refunding.value = false
  }
}

async function remove() {
  if (!p.value) return
  try {
    await contestStore.deleteParticipant(p.value.id)
    toast.success('Inscripción eliminada')
    await navigateTo(backTo.value)
  } catch {
    toast.error('Error al eliminar')
  }
}
</script>

<template>
  <div class="max-w-[1400px] mx-auto space-y-6">
    <NuxtLink
      :to="backTo"
      class="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
    >
      <ArrowLeft class="w-4 h-4" />
      Inscripciones
    </NuxtLink>

    <!-- Loading -->
    <div v-if="pending && !detail" class="space-y-6">
      <div class="flex items-center gap-5">
        <Skeleton class="w-20 h-20 rounded-2xl" />
        <div class="space-y-2 flex-1">
          <Skeleton class="h-7 w-64" />
          <Skeleton class="h-4 w-80" />
        </div>
      </div>
      <Skeleton class="h-64 w-full rounded-xl" />
    </div>

    <!-- Errors -->
    <div v-else-if="loadError" class="py-24 text-center space-y-2">
      <p class="text-sm font-semibold">
        {{ loadError === 403 ? 'No tienes acceso a esta inscripción' : loadError === 404 ? 'Esta inscripción no existe o se ha eliminado' : 'No se pudo cargar la inscripción' }}
      </p>
      <NuxtLink :to="backTo" class="text-sm underline underline-offset-4">Volver a inscripciones</NuxtLink>
    </div>

    <template v-else-if="detail && p">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-start gap-5">
        <button
          v-if="detail.avatarUrl"
          type="button"
          class="w-20 h-20 rounded-2xl bg-muted overflow-hidden shrink-0 cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :aria-label="`Ver la foto de ${fullName} en grande`"
          @click="avatarOpen = true"
        >
          <img :src="detail.avatarUrl" :alt="fullName" class="w-full h-full object-cover">
        </button>
        <div v-else class="w-20 h-20 rounded-2xl bg-muted overflow-hidden flex items-center justify-center text-2xl font-bold text-muted-foreground shrink-0">
          <span>{{ initials }}</span>
        </div>

        <Dialog v-if="detail.avatarUrl" v-model:open="avatarOpen">
          <DialogContent class="max-w-[min(90vw,512px)] p-0 overflow-hidden border-0 bg-transparent shadow-none">
            <DialogTitle class="sr-only">{{ fullName }}</DialogTitle>
            <img :src="detail.avatarUrl" :alt="fullName" class="w-full h-auto rounded-2xl object-cover">
          </DialogContent>
        </Dialog>

        <div class="flex-1 min-w-0 space-y-2">
          <div>
            <p v-if="detail.contest" class="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{{ detail.contest.name }}</p>
            <h1 class="text-2xl sm:text-3xl font-bold tracking-tight break-words">{{ fullName }}</h1>
          </div>
          <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            <Badge v-if="detail.category" variant="outline" class="font-bold uppercase text-[10px] tracking-widest">{{ detail.category.name }}</Badge>
            <span class="inline-flex items-center gap-1.5"><Calendar class="w-4 h-4" /> Inscrito el {{ fmtDate(p.created_at) }}</span>
            <Badge
              v-if="p.payment_status === 'paid'"
              class="font-bold uppercase text-[10px] tracking-widest bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-700 border"
            >Pagado{{ p.amount_paid_cents ? ` · €${(p.amount_paid_cents / 100).toFixed(2)}` : '' }}</Badge>
            <Badge v-else-if="p.payment_status === 'refunded'" variant="outline" class="font-bold uppercase text-[10px] tracking-widest">Reembolsado</Badge>
            <Badge v-else-if="p.payment_status === 'partial_refund'" variant="outline" class="font-bold uppercase text-[10px] tracking-widest text-amber-700 dark:text-amber-400">
              Reembolso parcial €{{ ((p.amount_refunded_cents ?? 0) / 100).toFixed(2) }}
            </Badge>
            <Badge v-else variant="outline" class="font-bold uppercase text-[10px] tracking-widest">Gratis</Badge>
          </div>
          <div class="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <a v-if="p.phone" :href="`tel:${p.phone}`" class="inline-flex items-center gap-1.5 hover:underline underline-offset-4"><Phone class="w-4 h-4 text-muted-foreground" /> {{ p.phone }}</a>
          </div>
        </div>

        <div class="flex gap-2 shrink-0">
          <AlertDialog v-if="p.payment_status === 'paid'">
            <AlertDialogTrigger as-child>
              <Button variant="outline" size="sm" class="gap-1.5" :disabled="refunding">
                <RotateCcw class="w-4 h-4" /> Reembolsar
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reembolsar inscripción</AlertDialogTitle>
                <AlertDialogDescription>Se devolverá el pago de {{ fullName }} a través de Stripe.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction @click="refund">Reembolsar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <AlertDialog v-if="!locked">
            <AlertDialogTrigger as-child>
              <Button variant="outline" size="sm" class="gap-1.5 text-red-600 hover:text-red-700">
                <Trash2 class="w-4 h-4" /> Eliminar
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Eliminar inscripción</AlertDialogTitle>
                <AlertDialogDescription>Se eliminará la inscripción de {{ fullName }}, con sus respuestas y archivos. No se puede deshacer.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction class="bg-red-600 hover:bg-red-700" @click="remove">Eliminar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <!-- Body -->
      <div class="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)] items-start">
        <section class="rounded-xl border bg-card p-5">
          <h2 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-4">Datos personales</h2>
          <dl class="space-y-3 text-sm">
            <div v-for="row in coreRows" :key="row.label">
              <dt class="text-muted-foreground">{{ row.label }}</dt>
              <dd class="font-medium break-words">{{ row.value }}</dd>
            </div>
          </dl>
        </section>

        <section class="rounded-xl border bg-card p-5">
          <h2 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-4">Respuestas</h2>
          <dl v-if="answerFields.length" class="grid gap-x-8 gap-y-5 sm:grid-cols-2 text-sm">
            <div v-for="f in answerFields" :key="f.id">
              <dt class="text-muted-foreground mb-0.5">{{ f.label }}</dt>
              <dd v-if="!hasAnswer(f)" class="text-muted-foreground/70 italic">Sin respuesta</dd>
              <dd v-else-if="isUrl(f.displayValue)">
                <a :href="f.displayValue.trim()" target="_blank" rel="noopener noreferrer" class="underline underline-offset-4 break-all">{{ f.displayValue }}</a>
              </dd>
              <dd v-else class="font-medium whitespace-pre-wrap break-words">{{ f.displayValue }}</dd>
            </div>
          </dl>
          <p v-else class="text-sm text-muted-foreground">
            {{ detail.responses?.formSchemaId ? 'No respondió preguntas adicionales.' : 'Sin respuestas de formulario: se añadió a mano o por CSV, o se inscribió antes de publicar el formulario.' }}
          </p>
        </section>
      </div>

      <!-- Files -->
      <section v-if="fileFields.length" class="space-y-4">
        <h2 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Archivos <span class="tabular-nums">({{ fileCount }})</span>
        </h2>
        <div v-for="f in fileFields" :key="f.id" class="space-y-2">
          <h3 class="text-sm font-semibold">{{ f.label }}</h3>
          <div v-if="fileReferences(f).length" class="space-y-3">
            <FilePreview
              v-for="file in fileReferences(f)"
              :key="file.path"
              :participant-id="p.id"
              :file="file"
              :opening-path="openingPath"
              @open="(fileRef, mode) => openFile(p!.id, fileRef, mode)"
            />
          </div>
          <div v-else class="rounded-xl border border-dashed px-4 py-4 text-sm text-muted-foreground flex items-center gap-2">
            <Paperclip class="w-4 h-4" /> Sin archivo
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
