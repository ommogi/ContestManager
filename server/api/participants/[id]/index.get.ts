// server/api/participants/[id]/index.get.ts
// Everything about one inscription, for the organizer's inscription page:
// the participant row, its category and contest, the profile photo of the
// account that enrolled (if any), and the form answers resolved against the
// schema version they answered.
//
// Same gate as form-responses.get.ts: the contest is read from the participant
// row and the organizer check runs against THAT contest, so a participant id
// from another organization's contest answers 403.

import { defineEventHandler, createError, getRouterParam } from 'h3'
import { serverSupabaseAdmin, requireContestOrganizer } from '~~/server/utils/supabase'
import {
  loadFormResponsesForParticipants,
  toParticipantCoreRow,
  FormResponsesQueryError,
  type FormResponsesClient,
} from '~~/server/utils/form-responses'

export default defineEventHandler(async (event) => {
  const participantId = getRouterParam(event, 'id')
  if (!participantId) throw createError({ statusCode: 400, statusMessage: 'Missing participant ID' })

  const admin = serverSupabaseAdmin()

  const { data, error } = await admin
    .from('participants')
    .select('*, categories(id, name), contests(id, name, slug, status)')
    .eq('id', participantId)
    .maybeSingle()

  if (error) {
    console.error('[participant] lookup failed:', error.message)
    throw createError({ statusCode: 500, statusMessage: 'internal_error' })
  }
  // The embedded selects defeat the generated row type; read it as a plain record.
  const participant = data as Record<string, any> | null
  if (!participant) throw createError({ statusCode: 404, statusMessage: 'participant_not_found' })

  await requireContestOrganizer(event, String(participant.contest_id))

  const { categories: category, contests: contest, ...row } = participant

  let avatarUrl: string | null = null
  if (row.user_id) {
    const { data: profile } = await admin
      .from('profiles')
      .select('avatar_url')
      .eq('id', row.user_id)
      .maybeSingle()
    avatarUrl = (profile as { avatar_url?: string | null } | null)?.avatar_url ?? null
  }

  try {
    const [responses] = await loadFormResponsesForParticipants(
      admin as unknown as FormResponsesClient,
      [toParticipantCoreRow(row)],
    )
    return { participant: row, category: category ?? null, contest: contest ?? null, avatarUrl, responses: responses ?? null }
  } catch (err) {
    if (err instanceof FormResponsesQueryError) {
      console.error('[participant] form responses failed:', err.message)
      throw createError({ statusCode: 500, statusMessage: 'internal_error' })
    }
    throw err
  }
})
