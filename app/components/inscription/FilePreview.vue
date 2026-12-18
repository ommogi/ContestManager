<script setup lang="ts">
// One attachment shown in place on the inscription page: a PDF viewer, an
// audio or video player, or an image that opens full size. Everything else
// gets its icon and the Open / Download buttons only.
//
// The bucket is private, so every preview needs a signed link, and those live
// five minutes. The link is requested when the card scrolls into view, and a
// player that fails (an expired link on a later seek) asks for a fresh one once
// and resumes where it was.
import { computed, onBeforeUnmount, ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Download, ExternalLink, Loader2 } from 'lucide-vue-next'
import type { FormFileReference } from '~~/shared/inscription-form'
import { fetchSignedFileUrl, fileIcon, formatBytes } from '@/composables/useFormResponses'

const props = defineProps<{
  participantId: string
  file: FormFileReference
  openingPath?: string | null
}>()

const emit = defineEmits<{
  open: [file: FormFileReference, mode: 'view' | 'download']
}>()

const kind = computed(() => {
  const m = props.file.mimeType || ''
  if (m === 'application/pdf') return 'pdf'
  if (m.startsWith('audio/')) return 'audio'
  if (m.startsWith('video/')) return 'video'
  if (m.startsWith('image/')) return 'image'
  return 'other'
})

const root = ref<HTMLElement | null>(null)
const src = ref<string | null>(null)
const loading = ref(false)
const failed = ref(false)
const retried = ref(false)
const zoomOpen = ref(false)
let blobUrl: string | null = null

async function load() {
  if (kind.value === 'other' || src.value || loading.value) return
  loading.value = true
  failed.value = false
  try {
    const url = await fetchSignedFileUrl(props.participantId, props.file.path, true)
    if (kind.value === 'pdf') {
      // Framed from a blob: URL so the viewer does not depend on how Storage
      // answers cross-origin framing.
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      blobUrl = URL.createObjectURL(new Blob([await res.arrayBuffer()], { type: 'application/pdf' }))
      src.value = blobUrl
    } else {
      src.value = url
    }
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

const { stop } = useIntersectionObserver(root, ([entry]) => {
  if (entry?.isIntersecting) {
    load()
    stop()
  }
}, { rootMargin: '200px' })

async function onMediaError(e: Event) {
  const el = e.target as HTMLMediaElement
  if (retried.value) { failed.value = true; return }
  retried.value = true
  const at = el.currentTime
  const wasPlaying = !el.paused
  try {
    src.value = await fetchSignedFileUrl(props.participantId, props.file.path, true)
    el.addEventListener('loadedmetadata', () => {
      el.currentTime = at
      if (wasPlaying) el.play().catch(() => {})
    }, { once: true })
  } catch {
    failed.value = true
  }
}

onBeforeUnmount(() => {
  if (blobUrl) URL.revokeObjectURL(blobUrl)
})
</script>

<template>
  <div ref="root" class="rounded-xl border bg-card overflow-hidden">
    <div class="flex items-center gap-3 px-4 py-3 border-b">
      <component :is="fileIcon(file.mimeType)" class="w-4 h-4 text-muted-foreground shrink-0" />
      <div class="flex-1 min-w-0">
        <p class="text-sm font-medium truncate" :title="file.name">{{ file.name }}</p>
        <p class="text-xs text-muted-foreground">{{ formatBytes(file.size) }}</p>
      </div>
      <Loader2 v-if="openingPath === file.path" class="w-4 h-4 animate-spin text-muted-foreground" />
      <template v-else>
        <Button variant="ghost" size="sm" class="h-8 gap-1.5" :aria-label="`Abrir ${file.name}`" @click="emit('open', file, 'view')">
          <ExternalLink class="w-4 h-4" />
          <span class="hidden sm:inline">Abrir</span>
        </Button>
        <Button variant="ghost" size="sm" class="h-8 gap-1.5" :aria-label="`Descargar ${file.name}`" @click="emit('open', file, 'download')">
          <Download class="w-4 h-4" />
          <span class="hidden sm:inline">Descargar</span>
        </Button>
      </template>
    </div>

    <template v-if="kind !== 'other'">
      <p v-if="failed" class="px-4 py-6 text-sm text-muted-foreground text-center">
        No se pudo cargar la vista previa. Usa «Abrir» o «Descargar».
      </p>
      <template v-else-if="!src">
        <Skeleton v-if="kind === 'pdf'" class="h-[600px] w-full rounded-none" />
        <Skeleton v-else-if="kind === 'audio'" class="h-14 w-full rounded-none" />
        <Skeleton v-else class="aspect-video w-full rounded-none" />
      </template>
      <iframe
        v-else-if="kind === 'pdf'"
        :src="src"
        :title="file.name"
        class="block w-full h-[600px] bg-muted"
      />
      <div v-else-if="kind === 'audio'" class="px-4 py-3">
        <audio :src="src" controls preload="metadata" class="w-full" @error="onMediaError" />
      </div>
      <div v-else-if="kind === 'video'" class="bg-black flex justify-center">
        <video :src="src" controls preload="metadata" class="max-h-[480px] w-full" @error="onMediaError" />
      </div>
      <button v-else-if="kind === 'image'" type="button" class="block w-full bg-muted" :aria-label="`Ampliar ${file.name}`" @click="zoomOpen = true">
        <img :src="src" :alt="file.name" class="max-h-[420px] mx-auto object-contain">
      </button>
    </template>

    <Dialog v-if="kind === 'image'" v-model:open="zoomOpen">
      <DialogContent class="max-w-5xl w-[calc(100vw-2rem)] p-2">
        <DialogTitle class="sr-only">{{ file.name }}</DialogTitle>
        <img v-if="src" :src="src" :alt="file.name" class="max-h-[85vh] mx-auto object-contain">
      </DialogContent>
    </Dialog>
  </div>
</template>
