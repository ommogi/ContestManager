// Three calls that failed without anyone noticing: the type checker was not
// looking at these files, and each error was swallowed or hidden downstream.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEvent } from 'h3'
import type { EventHandler } from 'h3'

const { admin, calls, results, listSessions, createSession, rejectPending } = vi.hoisted(() => {
  const calls: { table: string; select: string }[] = []
  const results: Record<string, unknown> = {}
  const from = (table: string) => {
    const query: any = new Proxy({}, {
      get(_t, prop) {
        if (prop === 'then') return undefined
        if (prop === 'select') return (cols = '*') => { calls.push({ table, select: cols }); return query }
        if (prop === 'maybeSingle' || prop === 'single') return async () => ({ data: results[table] ?? null, error: null })
        return () => query
      },
    })
    return query
  }
  return {
    calls,
    results,
    admin: { from, rpc: vi.fn() },
    listSessions: vi.fn(),
    createSession: vi.fn(),
    rejectPending: vi.fn(),
  }
})

vi.mock('~~/server/utils/supabase', () => ({
  serverSupabaseAdmin: () => admin,
  requireOrgOwner: async () => ({ user: { id: 'user-1', email: 'owner@example.com' }, org: { id: 'org-1', name: 'Org' } }),
  internalError: (_e: unknown, err: unknown) => err,
}))
vi.mock('~~/server/utils/email', () => ({ sendJudgePoolInvitationEmail: vi.fn(async () => {}), sendContestStartedEmail: vi.fn(async () => {}) }))
vi.mock('~~/server/utils/stripe', () => ({ getStripe: () => ({ checkout: { sessions: { list: listSessions, create: createSession } } }) }))
vi.mock('~~/server/services/contest-activation', () => ({ rejectPendingJudgeInvitations: rejectPending }))

function run(handler: EventHandler, params: Record<string, string>, body?: unknown) {
  const event = createEvent(
    { method: 'POST', headers: { 'content-type': 'application/json' }, url: '/', body } as any,
    {} as any,
  )
  event.context.params = params
  return handler(event)
}

beforeEach(() => {
  calls.length = 0
  for (const key of Object.keys(results)) delete results[key]
  vi.clearAllMocks()
  vi.stubGlobal('useRuntimeConfig', () => ({ appBaseUrl: 'https://app.test' }))
})

describe('failures nobody saw', () => {
  it('resends a judge pool invitation with a rotated token', async () => {
    results.judge_pool_invitations = { id: 'inv-1', email: 'judge@example.com', invitation_status: 'pending' }
    admin.rpc.mockResolvedValue({ data: 'new-token', error: null })
    const { default: handler } = await import('../api/organizations/[orgId]/judge-pool/invitations/[id]/resend.post')

    await expect(run(handler, { orgId: 'org-1', id: 'inv-1' })).resolves.toEqual({ success: true })
    expect(admin.rpc).toHaveBeenCalledWith('rotate_judge_pool_invitation', { p_invitation_id: 'inv-1' })
  })

  it('names the contest when activation rejects the pending judges', async () => {
    results.contests = { id: 'c-1', name: 'Piano 2026', slug: 'piano', status: 'draft', organization_id: 'org-1', entry_fee_cents: 0 }
    admin.rpc.mockResolvedValue({ data: null, error: null })
    const { default: handler } = await import('../api/contests/[id]/index.patch')

    await run(handler, { id: 'piano' }, { status: 'active' }).catch(() => {})
    expect(calls.find(c => c.table === 'contests')?.select).toMatch(/\bname\b/)
    expect(rejectPending).toHaveBeenCalledWith(admin, 'c-1', 'Piano 2026')
  })

  it('looks for an open bundle checkout with a filter Stripe accepts', async () => {
    admin.rpc.mockResolvedValue({ data: [{ plan: 'pro', price_cents: 100, tickets: 1, activations: 1 }], error: null })
    listSessions.mockResolvedValue({ data: [
      { id: 'other', status: 'open', url: 'https://x', metadata: { organization_id: 'org-2', plan: 'pro' } },
      { id: 'mine', status: 'open', url: 'https://y', metadata: { organization_id: 'org-1', plan: 'pro' } },
    ] })
    const { default: handler } = await import('../api/billing/checkout.post')

    await expect(run(handler, {}, { plan: 'pro' })).resolves.toEqual({ url: 'https://y', id: 'mine' })
    expect(listSessions.mock.calls[0]![0]).not.toHaveProperty('customer_email')
    expect(listSessions.mock.calls[0]![0].customer_details).toEqual({ email: 'owner@example.com' })
    expect(createSession).not.toHaveBeenCalled()
  })
})
