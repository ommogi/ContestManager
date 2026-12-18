// Server configuration read from the environment at call time, so a value set
// in the hosting provider applies without a rebuild. Replaces Nuxt's
// `useRuntimeConfig()`; same names and defaults. Never import it from client
// code: it holds the Stripe secrets.
export function getServerConfig() {
  return {
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
    // Signing secret of the Connect endpoint (events on connected accounts:
    // direct-charge inscriptions, their refunds, account.updated). Stripe gives
    // that endpoint its own secret; `stripe listen` uses one for both streams.
    stripeConnectWebhookSecret: process.env.STRIPE_CONNECT_WEBHOOK_SECRET || '',
    platformFeeBps: process.env.PLATFORM_FEE_BPS || '500', // 500 bps = 5%
    appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:3000',
  }
}
