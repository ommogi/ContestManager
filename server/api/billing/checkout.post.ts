import { defineEventHandler, readBody, createError } from 'h3'
import { getServerConfig } from '~~/server/utils/config'
import { serverSupabaseAdmin, requireOrgOwner, internalError } from '~~/server/utils/supabase'
import { getStripe } from '~~/server/utils/stripe'
import { CheckoutPlanSchema } from '~~/server/utils/schemas'

const PLAN_NAMES: Record<'starter' | 'pro' | 'enterprise', string> = {
  starter: 'Starter — 50 tickets + 1 activación',
  pro: 'Pro — 200 tickets + 3 activaciones',
  enterprise: 'Enterprise — 1000 tickets + 10 activaciones',
}

export default defineEventHandler(async (event) => {
  const { user, org } = await requireOrgOwner(event)

  const rawBody = await readBody(event)
  const parsed = CheckoutPlanSchema.safeParse(rawBody)
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'invalid_plan' })
  }
  const { plan } = parsed.data

  const admin = serverSupabaseAdmin()

  const { data: bundles, error: bErr } = await admin.rpc('get_plan_bundles')
  if (bErr) throw internalError(event, bErr, 'rpc:get_plan_bundles')
  const bundle = (bundles as any[]).find((b) => b.plan === plan)
  if (!bundle) throw createError({ statusCode: 400, statusMessage: 'unknown_plan' })

  const config = getServerConfig()
  const baseUrl = config.appBaseUrl || 'http://localhost:3000'
  const stripe = getStripe()

  // Idempotency: reuse an open session for the same user+org+plan within 24h
  const idempotencyKey = `checkout-bundle:${user.id}:${org.id}:${plan}`
  try {
    const existingSessions = await stripe.checkout.sessions.list({
      // Not 1: the organization and plan are only checked on what comes back.
      limit: 100,
      status: 'open',
      // `customer_email` is not a filter `list` accepts: Stripe refused the
      // call, the catch below hid it, and no session was ever reused.
      customer_details: user.email ? { email: user.email } : undefined,
    })
    const existing = existingSessions.data.find(
      (s) => s.metadata?.organization_id === org.id && s.metadata?.plan === plan && s.status === 'open'
    )
    if (existing?.url) {
      return { url: existing.url, id: existing.id }
    }
  } catch {
    // fall through to create a new session
  }

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    payment_method_types: ['card'],
    customer_email: user.email ?? undefined,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'eur',
        unit_amount: bundle.price_cents,
        product_data: {
          name: PLAN_NAMES[plan],
          description: `${bundle.tickets} tickets · ${bundle.activations} activaciones`,
        },
      },
    }],
    metadata: {
      organization_id: org.id,
      plan,
    },
    success_url: `${baseUrl}/billing?purchase=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/billing?purchase=cancel`,
  })

  return { url: session.url, id: session.id }
})
