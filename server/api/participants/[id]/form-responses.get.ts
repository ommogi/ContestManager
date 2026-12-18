// server/api/participants/[id]/form-responses.get.ts
// One participant's custom-form answers (organizers only), for the detail panel.
//
// The route parameter is a participant, not a contest, so the contest has to be
// resolved first and the existing gate applied to THAT contest — otherwise the
// endpoint would be a way to read any participant of any contest.

import { defineEventHandler, createError, getRouterParam } from 'h3'
import { serverSupabaseAdmin, requireContestOrganizer } from '~~/server/utils/supabase'
import {
  loadFormResponsesForParticipants,
  toParticipantCoreRow,
  FormResponsesQueryError,
  PARTICIPANT_CORE_COLUMNS,
  type FormResponsesClient,
} from '~~/server/utils/form-responses'

export default defineEventHandler(async (event) => {
  const participantId = getRouterParam(event, 'id')
  if (!participantId) throw createError({ statusCode: 400, statusMessage: 'Missing participant ID' })

  const admin = serverSupabaseAdmin()

  // The gate needs `contest_id`; the core schema entries need the typed
  // columns their values live in (KAN-56/58). Both come from this one row, so
  // resolving a participant still costs three queries in total: this lookup,
  // the response row, and its schema.
  const { data, error } = await admin
    .from('participants')
    .select(`contest_id, ${PARTICIPANT_CORE_COLUMNS}`)
    .eq('id', participantId)
    .maybeSingle()

  if (error) {
    console.error('[form-responses] participant lookup failed:', error.message)
    throw createError({ statusCode: 500, statusMessage: 'internal_error' })
  }
  // The interpolated select defeats the row type; read it as a plain record.
  const participant = data as Record<string, unknown> | null
  if (!participant) {
    throw createError({ statusCode: 404, statusMessage: 'participant_not_found' })
  }

  await requireContestOrganizer(event, String(participant.contest_id))

  try {
    const [resolved] = await loadFormResponsesForParticipants(
      admin as unknown as FormResponsesClient,
      [toParticipantCoreRow(participant)],
    )
    // loadFormResponsesForParticipants always returns one entry per requested
    // id, so the fallback only guards against a future refactor.
    return resolved ?? {
      participantId,
      formSchemaId: null,
      schemaVersion: null,
      submittedAt: null,
      fields: [],
    }
  } catch (err) {
    if (err instanceof FormResponsesQueryError) {
      console.error('[form-responses] participant fetch failed:', err.message)
      throw createError({ statusCode: 500, statusMessage: 'internal_error' })
    }
    throw err
  }
})
