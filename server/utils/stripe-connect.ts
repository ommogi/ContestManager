// server/utils/stripe-connect.ts
// Where an inscription payment lives, and how to reach it.
//
// Inscriptions are charged as direct charges on the organization's connected
// account (see checkout.post.ts), so a refund or a receipt has to be requested
// with `stripeAccount`. Payments taken before that change were destination
// charges and live on the platform account. Rather than record the model per
// payment, the connected account is tried first and the platform second:
// Stripe answers `resource_missing` when the object is not on the account
// asked, which is exactly the signal needed.

export type StripeRequestOptions = { stripeAccount?: string }

/** Where the call ended up, so the caller can pick the right parameters. */
export type PaymentLocation = 'connected' | 'platform'

function isResourceMissing(err: unknown): boolean {
  const e = err as { code?: string; raw?: { code?: string } } | null
  return e?.code === 'resource_missing' || e?.raw?.code === 'resource_missing'
}

/**
 * Runs `fn` against the connected account and, if the object is not there,
 * against the platform account. Without a connected account it goes straight
 * to the platform.
 */
export async function withConnectedAccountFallback<T>(
  stripeAccount: string | null | undefined,
  fn: (options: StripeRequestOptions, location: PaymentLocation) => Promise<T>,
): Promise<T> {
  if (!stripeAccount) return fn({}, 'platform')
  try {
    return await fn({ stripeAccount }, 'connected')
  } catch (err) {
    if (!isResourceMissing(err)) throw err
    return fn({}, 'platform')
  }
}
