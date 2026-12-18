import { describe, it, expect, vi } from 'vitest'
import { withConnectedAccountFallback } from './stripe-connect'

// Refunds and receipts must find a payment wherever it lives: on the
// organization's connected account (direct charges, today) or on the platform
// (destination charges, before the switch).
const missing = Object.assign(new Error('No such payment_intent'), { code: 'resource_missing' })

describe('withConnectedAccountFallback', () => {
  it('asks the connected account first', async () => {
    const fn = vi.fn().mockResolvedValue('ok')
    await expect(withConnectedAccountFallback('acct_1', fn)).resolves.toBe('ok')
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenCalledWith({ stripeAccount: 'acct_1' }, 'connected')
  })

  it('falls back to the platform when the payment is not on the connected account', async () => {
    const fn = vi.fn().mockRejectedValueOnce(missing).mockResolvedValueOnce('legacy')
    await expect(withConnectedAccountFallback('acct_1', fn)).resolves.toBe('legacy')
    expect(fn).toHaveBeenNthCalledWith(2, {}, 'platform')
  })

  it('also recognises the code nested in raw, as stripe-node sometimes reports it', async () => {
    const nested = Object.assign(new Error('missing'), { raw: { code: 'resource_missing' } })
    const fn = vi.fn().mockRejectedValueOnce(nested).mockResolvedValueOnce('legacy')
    await expect(withConnectedAccountFallback('acct_1', fn)).resolves.toBe('legacy')
  })

  it('does not hide any other error behind a second attempt', async () => {
    const declined = Object.assign(new Error('charge_already_refunded'), { code: 'charge_already_refunded' })
    const fn = vi.fn().mockRejectedValue(declined)
    await expect(withConnectedAccountFallback('acct_1', fn)).rejects.toBe(declined)
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('goes straight to the platform without a connected account', async () => {
    const fn = vi.fn().mockResolvedValue('ok')
    await withConnectedAccountFallback(null, fn)
    expect(fn).toHaveBeenCalledWith({}, 'platform')
  })
})
