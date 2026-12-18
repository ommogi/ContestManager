// What happens when an API handler throws: a log line, Sentry, and the JSON the
// client receives.
//
// PII rule: `err.data` on a 400 holds the Zod `issues`, which can carry the
// rejected input (a mistyped DNI, an email). Neither the hosting provider's
// logs nor Sentry `extra` ever see that value — only the field path and the
// Zod error code. See `server/utils/redact.ts`.
import { getRequestURL, getResponseHeader, send, setResponseHeaders, setResponseStatus } from 'h3'
import type { H3Error, H3Event } from 'h3'
import { redactUrl, summarizeErrorData } from './redact'

async function report(error: H3Error, event: H3Event) {
  const status = error.statusCode || 500
  // Skip noisy 401/404 for API
  if (status === 401 || status === 404) return

  const url = redactUrl(event.path || '')
  const method = event.method || ''
  // Field paths + Zod codes only — never the received values.
  const safeData = summarizeErrorData(error.data)

  console.error(
    `[api-error] ${method} ${url} → ${status} :: ${error.statusMessage || error.message || 'unknown'}`,
    safeData ? JSON.stringify(safeData) : '',
  )

  if (process.env.SENTRY_DSN) {
    try {
      const Sentry = await import('@sentry/nextjs')
      Sentry.captureException(error, {
        tags: { status: String(status), method },
        extra: { url, data: safeData },
      })
    } catch {
      console.error('[error-handler] sentry capture failed')
    }
  }
}

/**
 * Sends the same error body Nitro sent in production, which the screens read
 * (`err.data.statusMessage`, `err.data.message`, `err.data.data`). h3's own
 * default has no `message`. An unexpected exception stays generic: its text
 * goes to the log and never to the client.
 */
export async function handleApiError(error: H3Error, event: H3Event) {
  await report(error, event)

  const sensitive = error.unhandled || error.fatal
  const statusCode = error.statusCode || 500
  const statusMessage = error.statusMessage || 'Server Error'
  if (sensitive) console.error(`[request error] [${event.method}] ${redactUrl(event.path || '')}`, error.cause ?? error)

  setResponseStatus(event, statusCode, statusMessage)
  setResponseHeaders(event, {
    'content-type': 'application/json',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'content-security-policy': "script-src 'none'; frame-ancestors 'none';",
  })
  if (statusCode === 404 || !getResponseHeader(event, 'cache-control')) {
    setResponseHeaders(event, { 'cache-control': 'no-cache' })
  }

  await send(event, JSON.stringify({
    error: true,
    url: getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).href,
    statusCode,
    statusMessage,
    message: sensitive ? 'Server Error' : error.message,
    data: sensitive ? undefined : error.data,
  }, null, 2))
}
