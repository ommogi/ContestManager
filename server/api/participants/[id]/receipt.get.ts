import { defineEventHandler, createError, getRouterParam } from 'h3'
import { serverSupabaseAdmin, requireAuth, internalError } from '~~/server/utils/supabase'
import { getStripe } from '~~/server/utils/stripe'
import { withConnectedAccountFallback } from '~~/server/utils/stripe-connect'

export default defineEventHandler(async (event) => {
  const user = requireAuth(event)

  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'Missing participant id' })

  const admin = serverSupabaseAdmin()

  const { data: p, error: pErr } = await admin
    .from('participants')
    .select('id, user_id, contest_id, stripe_payment_intent_id, payment_status, amount_paid_cents, amount_refunded_cents, created_at')
    .eq('id', id)
    .maybeSingle()
  if (pErr) throw internalError(event, pErr, 'participants.select')
  if (!p) throw createError({ statusCode: 404, statusMessage: 'participant_not_found' })
  if (p.user_id !== user.id) throw createError({ statusCode: 403, statusMessage: 'forbidden' })
  if (!p.stripe_payment_intent_id) {
    throw createError({ statusCode: 404, statusMessage: 'no_payment_intent' })
  }

  // Direct charges live on the organization's connected account; payments
  // from before the switch, on the platform.
  const { data: contestRow } = await admin
    .from('contests')
    .select('organizations(stripe_account_id)')
    .eq('id', p.contest_id)
    .maybeSingle()
  const stripeAccount = (contestRow as any)?.organizations?.stripe_account_id ?? null
  const paymentIntent = p.stripe_payment_intent_id

  const stripe = getStripe()
  try {
    const pi = await withConnectedAccountFallback(stripeAccount, options =>
      stripe.paymentIntents.retrieve(paymentIntent, {
        expand: ['latest_charge', 'latest_charge.refunds'],
      } as any, options))
    const charge: any = (pi as any).latest_charge
    const receiptUrl: string | null = charge?.receipt_url ?? null
    const refundId: string | null = charge?.refunds?.data?.[0]?.id ?? null
    return {
      receipt_url: receiptUrl,
      refund_id: refundId,
      payment_status: p.payment_status,
      amount_paid_cents: p.amount_paid_cents,
      amount_refunded_cents: p.amount_refunded_cents,
      paid_at: p.created_at,
    }
  } catch (err: any) {
    throw internalError(event, err, 'stripe.paymentIntents.retrieve', 'stripe_error')
  }
})
