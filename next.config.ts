import type { NextConfig } from 'next'

/* -------------------------------------------------------------------------- */
/* Security headers (KAN-39)                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Origin of a URL, or null when the value is missing or unparseable. Read from
 * the environment at build time: a CSP naming a Supabase project the app no
 * longer talks to is worse than none, because it looks enforced and is not.
 */
function originOf(raw: string | undefined): string | null {
  if (!raw) return null
  try {
    return new URL(raw).origin
  } catch {
    return null
  }
}

const supabaseOrigin = originOf(process.env.SUPABASE_URL)
const sentryOrigin = originOf(process.env.SENTRY_DSN)

/**
 * Content-Security-Policy, served in **Report-Only** mode: Next streams the
 * page in inline scripts, so enforcing `script-src 'self'` would stop the app
 * from booting. Those inline scripts are the one violation expected in every
 * report; anything else is worth a look.
 *
 *   * Supabase: https for REST and Storage, wss for Realtime.
 *   * Sentry: the DSN host, only when SENTRY_DSN is set.
 *   * Stripe: nothing. Checkout is a top-level navigation.
 *   * Fontshare: the Satoshi typeface (src/app/layout.tsx).
 */
const cspReportOnly = [
  `default-src 'self'`,
  `base-uri 'self'`,
  `form-action 'self'`,
  `frame-ancestors 'none'`,
  // blob: is the inscription page's PDF viewer; media-src lets its audio and
  // video players stream signed links from Storage.
  `frame-src blob:`,
  `object-src 'none'`,
  `script-src 'self'`,
  `style-src 'self' 'unsafe-inline' https://api.fontshare.com`,
  `font-src 'self' https://cdn.fontshare.com`,
  // blob: covers jsPDF's generated documents and canvas-derived images.
  `img-src 'self' data: blob:${supabaseOrigin ? ` ${supabaseOrigin}` : ''}`,
  `media-src 'self' blob:${supabaseOrigin ? ` ${supabaseOrigin}` : ''}`,
  `connect-src 'self'${supabaseOrigin ? ` ${supabaseOrigin} ${supabaseOrigin.replace(/^http/, 'ws')}` : ''}${sentryOrigin ? ` ${sentryOrigin}` : ''}`,
  `report-uri /api/csp-report`,
].join('; ')

const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // No `preload`: that requires every subdomain to serve HTTPS and is slow to
  // leave. Decide it separately, on purpose.
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy-Report-Only': cspReportOnly,
}

const nextConfig: NextConfig = {
  // Bottom left is where the user menu lives.
  devIndicators: { position: 'bottom-right' },
  poweredByHeader: false,
  // The only values the browser receives. They are copied to their own names so
  // server code keeps reading SUPABASE_URL at run time. Never add
  // SUPABASE_SERVICE_KEY here.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_URL || '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || '',
    NEXT_PUBLIC_SENTRY_DSN: process.env.SENTRY_DSN || '',
    NEXT_PUBLIC_SENTRY_ENVIRONMENT: process.env.SENTRY_ENVIRONMENT || '',
    NEXT_PUBLIC_APP_VERSION: process.env.APP_VERSION || '',
  },
  turbopack: {
    root: import.meta.dirname,
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: Object.entries(securityHeaders).map(([key, value]) => ({ key, value })),
    }]
  },
}

export default nextConfig
