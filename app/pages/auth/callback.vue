<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next'
import { toast } from 'vue-sonner'

definePageMeta({
  layout: 'auth',
  middleware: []
})

const authStore = useAuthStore()
const route = useRoute()

const returnTo = computed(() => {
  const raw = (route.query.returnTo as string) || ''
  if (raw && raw.startsWith('/') && !raw.startsWith('//')) return raw
  return ''
})

onMounted(async () => {
  // Supabase reports a used or expired email link in the URL hash
  const linkError = new URLSearchParams(window.location.hash.slice(1)).get('error_code')

  // Give Supabase a moment to process the URL hash / token
  await new Promise((r) => setTimeout(r, 300))

  // Re-fetch session (handles magic link token in URL hash)
  await authStore.init()

  if (!authStore.isAuthenticated) {
    if (linkError === 'otp_expired') toast.error('El enlace ha caducado o ya se ha usado. Pide uno nuevo.')
    const loginTarget = returnTo.value
      ? `/auth/login?returnTo=${encodeURIComponent(returnTo.value)}`
      : '/auth/login'
    await navigateTo(loginTarget)
    return
  }

  // Route based on onboarding completeness
  if (authStore.needsOnboarding || authStore.needsOrgSetup) {
    const obTarget = returnTo.value
      ? `/onboarding?returnTo=${encodeURIComponent(returnTo.value)}`
      : '/onboarding'
    await navigateTo(obTarget)
    return
  }

  if (returnTo.value) {
    await navigateTo(returnTo.value)
    return
  }

  await navigateTo(authStore.homePath)
})
</script>

<template>
  <div class="flex flex-col items-center gap-4 py-8 text-muted-foreground">
    <Loader2 class="w-8 h-8 animate-spin" />
    <p class="text-sm">Verificando sesión…</p>
  </div>
</template>
