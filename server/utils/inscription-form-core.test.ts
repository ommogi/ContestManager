// Lives under server/ because vitest.config.ts only collects server/**/*.test.ts,
// even though the module under test is in shared/.
import { describe, it, expect } from 'vitest'
import {
  CORE_FIELD_IDS,
  IRREDUCIBLE_CORE_FIELD_IDS,
  CORE_FIELD_DEFINITIONS,
  isCoreFieldId,
  isIrreducibleCoreFieldId,
  coreFieldColumn,
  buildDefaultFormFields,
  validateCoreFields,
  reconcileFormFields,
  resolvePublishedFields,
  visibleFields,
} from '../../shared/inscription-form-core'
import { CheckoutEnrollmentSchema, EnrollBodySchema, FormSchemaBodySchema } from './schemas'
import type { FormField } from '../../shared/inscription-form'

function custom(id: string, order: number, overrides: Partial<FormField> = {}): FormField {
  return {
    id,
    type: 'text',
    label: id,
    required: false,
    order,
    hidden: false,
    validation: {},
    ...overrides,
  } as FormField
}

const defaults = buildDefaultFormFields()

// The order a form renders in: the four minimum fields pinned first, then the
// optional core block in catalogue order.
const RENDER_ORDER = [
  'core.first_name', 'core.last_name', 'core.birthdate', 'core.email',
  'core.dni', 'core.country', 'core.phone',
]
const core = (id: string) => defaults.find(f => f.id === id)!

describe('core field catalogue', () => {
  it('covers the seven fields the public form renders today', () => {
    expect(CORE_FIELD_IDS).toEqual([
      'core.first_name', 'core.last_name', 'core.birthdate',
      'core.dni', 'core.country', 'core.phone', 'core.email',
    ])
  })

  // `core.email` joined the list in KAN-65, for a different reason than the
  // other three: not the age guard, but the fact that a confirmation mail is
  // the only acknowledgement an inscription gives.
  it('marks first_name, last_name, birthdate and email as irreducible', () => {
    expect(IRREDUCIBLE_CORE_FIELD_IDS).toEqual([
      'core.first_name', 'core.last_name', 'core.birthdate', 'core.email',
    ])
    expect(isIrreducibleCoreFieldId('core.dni')).toBe(false)
    expect(isIrreducibleCoreFieldId('core.country')).toBe(false)
    expect(isIrreducibleCoreFieldId('core.phone')).toBe(false)
  })

  it('never lets an irreducible field be hidden or optional', () => {
    for (const d of CORE_FIELD_DEFINITIONS) {
      const irreducible = isIrreducibleCoreFieldId(d.id)
      expect(d.hideAllowed).toBe(!irreducible)
      expect(d.optionalAllowed).toBe(!irreducible)
    }
  })

  it('maps every core field to a participants column', () => {
    expect(coreFieldColumn('core.first_name')).toBe('first_name')
    expect(coreFieldColumn('core.birthdate')).toBe('birthdate')
    expect(coreFieldColumn('obra')).toBeNull()
  })

  it('recognises reserved ids only for the known seven', () => {
    expect(isCoreFieldId('core.dni')).toBe(true)
    expect(isCoreFieldId('core.nickname')).toBe(false)
    expect(isCoreFieldId('dni')).toBe(false)
  })
})

describe('buildDefaultFormFields', () => {
  it('builds the seven visible core fields with the minimum four pinned first', () => {
    expect(defaults.map(f => f.id)).toEqual(RENDER_ORDER)
    expect(defaults.every(f => f.hidden === false)).toBe(true)
    expect(defaults.every(f => f.isCore === true)).toBe(true)
    expect(defaults.map(f => f.order)).toEqual([0, 1, 2, 3, 4, 5, 6])
  })

  it('keeps phone optional and the rest required, as today', () => {
    expect(core('core.phone').required).toBe(false)
    expect(core('core.first_name').required).toBe(true)
    expect(core('core.dni').required).toBe(true)
    expect(core('core.email').required).toBe(true)
  })

  it('carries the dni custom rule through to validation', () => {
    expect(core('core.dni').validation.customRule).toBe('dni')
  })

  it('passes its own validation', () => {
    expect(validateCoreFields(defaults)).toEqual([])
  })
})

describe('validateCoreFields', () => {
  it('accepts hiding dni, country and phone', () => {
    for (const id of ['core.dni', 'core.country', 'core.phone']) {
      const fields = defaults.map(f => (f.id === id ? { ...f, hidden: true, required: false } : f))
      expect(validateCoreFields(fields)).toEqual([])
    }
  })

  it('rejects hiding each irreducible field, in Spanish', () => {
    for (const id of IRREDUCIBLE_CORE_FIELD_IDS) {
      const fields = defaults.map(f => (f.id === id ? { ...f, hidden: true } : f))
      const issues = validateCoreFields(fields)
      expect(issues).toHaveLength(1)
      expect(issues[0]!.fieldId).toBe(id)
      expect(issues[0]!.message).toMatch(/no se puede ocultar/)
    }
  })

  it('rejects making an irreducible field optional', () => {
    const fields = defaults.map(f => (f.id === 'core.birthdate' ? { ...f, required: false } : f))
    const issues = validateCoreFields(fields)
    expect(issues[0]!.message).toMatch(/obligatorio/)
  })

  it('rejects deleting an irreducible field', () => {
    const fields = defaults.filter(f => f.id !== 'core.last_name')
    const issues = validateCoreFields(fields)
    expect(issues).toHaveLength(1)
    expect(issues[0]!.message).toMatch(/no se puede eliminar/)
  })

  it('accepts deleting an optional core field outright', () => {
    expect(validateCoreFields(defaults.filter(f => f.id !== 'core.dni'))).toEqual([])
  })

  it('tolerates a legacy schema that declares no core field at all', () => {
    expect(validateCoreFields([custom('obra', 0), custom('profesor', 1)])).toEqual([])
  })

  it('but demands every irreducible field once any core field is declared', () => {
    const issues = validateCoreFields([core('core.dni'), custom('obra', 1)])
    expect(issues.map(i => i.fieldId).sort()).toEqual([
      'core.birthdate', 'core.email', 'core.first_name', 'core.last_name',
    ])
  })

  it('rejects changing a core field\'s type', () => {
    const fields = defaults.map(f => (f.id === 'core.birthdate' ? { ...f, type: 'text' as const } : f))
    expect(validateCoreFields(fields)[0]!.message).toMatch(/no puede cambiar de tipo/)
  })

  it('rejects a custom field squatting on the reserved prefix', () => {
    const issues = validateCoreFields([...defaults, custom('core.nickname', 7)])
    expect(issues).toHaveLength(1)
    expect(issues[0]!.message).toMatch(/reservado/)
  })

  it('ignores ordinary custom fields', () => {
    expect(validateCoreFields([...defaults, custom('obra', 7), custom('profesor', 8)])).toEqual([])
  })

  it('reports every violation at once, not just the first', () => {
    const fields = defaults
      .filter(f => f.id !== 'core.first_name')
      .map(f => (f.id === 'core.birthdate' ? { ...f, hidden: true } : f))
    expect(validateCoreFields(fields).length).toBe(2)
  })
})

describe('reconcileFormFields', () => {
  it('keeps a custom field below the pinned minimum fields', () => {
    const fields: FormField[] = [
      { ...core('core.first_name'), order: 0 },
      custom('obra', 1),
      { ...core('core.last_name'), order: 2 },
      { ...core('core.birthdate'), order: 3 },
      { ...core('core.dni'), order: 4 },
      { ...core('core.country'), order: 5 },
      { ...core('core.phone'), order: 6 },
      { ...core('core.email'), order: 7 },
    ]
    const result = reconcileFormFields(fields)
    expect(result.map(f => f.id)).toEqual([
      'core.first_name', 'core.last_name', 'core.birthdate', 'core.email',
      'obra', 'core.dni', 'core.country', 'core.phone',
    ])
  })

  it('pins the minimum fields: only their wording is kept', () => {
    const result = reconcileFormFields([
      custom('obra', 0),
      { ...core('core.email'), order: 1, label: 'Correu electrònic', description: 'Per avisar-te', width: 'half', placeholder: 'x@y', validation: { required: true, pattern: '.*@example\\.com' } },
      { ...core('core.first_name'), order: 2, label: 'Nom', validation: { required: true, minLength: 40 } },
      { ...core('core.last_name'), order: 3 },
      { ...core('core.birthdate'), order: 4 },
    ])
    expect(result.slice(0, 4).map(f => f.id)).toEqual(['core.first_name', 'core.last_name', 'core.birthdate', 'core.email'])
    const email = result.find(f => f.id === 'core.email')!
    expect(email.label).toBe('Correu electrònic')
    expect(email.description).toBe('Per avisar-te')
    expect(email.width).toBe('full')
    expect(email.placeholder).toBeUndefined()
    expect(email.validation).toEqual({ required: true })
    expect(result.find(f => f.id === 'core.first_name')!.validation).toEqual({ required: true })
    expect(result.find(f => f.id === 'core.first_name')!.label).toBe('Nom')
  })

  it('renumbers order densely from zero', () => {
    const result = reconcileFormFields([
      { ...core('core.first_name'), order: 40 },
      custom('obra', 5),
      { ...core('core.last_name'), order: 90 },
    ])
    expect(result.map(f => f.order)).toEqual(result.map((_, i) => i))
  })

  it('restores an omitted optional core field as hidden and not required', () => {
    const result = reconcileFormFields(defaults.filter(f => f.id !== 'core.dni'))
    const dni = result.find(f => f.id === 'core.dni')!
    expect(dni.hidden).toBe(true)
    expect(dni.required).toBe(false)
    expect(dni.validation.required).toBe(false)
  })

  it('restores an omitted irreducible core field visible and required', () => {
    const result = reconcileFormFields(defaults.filter(f => f.id !== 'core.birthdate'))
    const birthdate = result.find(f => f.id === 'core.birthdate')!
    expect(birthdate.hidden).toBe(false)
    expect(birthdate.required).toBe(true)
  })

  it('forces the invariants back on if a payload slipped past validation', () => {
    const result = reconcileFormFields(
      defaults.map(f => (f.id === 'core.first_name' ? { ...f, hidden: true, required: false } : f)),
    )
    const first = result.find(f => f.id === 'core.first_name')!
    expect(first.hidden).toBe(false)
    expect(first.required).toBe(true)
  })

  it('honours dni marked optional and keeps validation.required in step', () => {
    const result = reconcileFormFields(
      defaults.map(f => (f.id === 'core.dni' ? { ...f, required: false } : f)),
    )
    const dni = result.find(f => f.id === 'core.dni')!
    expect(dni.required).toBe(false)
    expect(dni.validation.required).toBe(false)
    expect(dni.validation.customRule).toBe('dni')
  })

  it('keeps a relabelled core field but never a retyped or re-ided one', () => {
    const result = reconcileFormFields(
      defaults.map(f => (f.id === 'core.dni' ? { ...f, label: 'Documento', type: 'number' as const } : f)),
    )
    const dni = result.find(f => f.id === 'core.dni')!
    expect(dni.label).toBe('Documento')
    expect(dni.type).toBe('text')
    expect(dni.isCore).toBe(true)
  })

  it('always produces the full catalogue plus the custom fields', () => {
    const result = reconcileFormFields([custom('obra', 0)])
    expect(result).toHaveLength(CORE_FIELD_IDS.length + 1)
    expect(result.filter(f => f.isCore)).toHaveLength(CORE_FIELD_IDS.length)
  })

  it('is idempotent', () => {
    const once = reconcileFormFields([...defaults, custom('obra', 99)])
    expect(reconcileFormFields(once)).toEqual(once)
  })
})

describe('FormSchemaBodySchema core rules', () => {
  it('accepts the default schema plus a custom field', () => {
    const result = FormSchemaBodySchema.safeParse({ fields: [...defaults, custom('obra', 7)] })
    expect(result.success).toBe(true)
  })

  it('rejects a hidden birthdate over the wire', () => {
    const result = FormSchemaBodySchema.safeParse({
      fields: defaults.map(f => (f.id === 'core.birthdate' ? { ...f, hidden: true } : f)),
    })
    expect(result.success).toBe(false)
    expect(result.error!.issues.some(i => /no se puede ocultar/.test(i.message))).toBe(true)
  })

  it('rejects a missing first_name once the schema declares core fields', () => {
    const result = FormSchemaBodySchema.safeParse({
      fields: defaults.filter(f => f.id !== 'core.first_name'),
    })
    expect(result.success).toBe(false)
  })

  it('still accepts a purely custom schema (the pre-KAN-56 shape)', () => {
    // Every schema already in the database, and everything the current builder
    // emits, carries no core entry. Those contests render the default core
    // block plus their custom fields, so nothing is missing — rejecting them
    // would 400 the whole existing estate.
    const result = FormSchemaBodySchema.safeParse({ fields: [custom('obra', 0)] })
    expect(result.success).toBe(true)
  })

  it('accepts isCore on a field without tripping .strict()', () => {
    const result = FormSchemaBodySchema.safeParse({ fields: defaults })
    expect(result.success).toBe(true)
  })
})

describe('resolvePublishedFields', () => {
  it('falls back to today\'s form when no schema is published', () => {
    expect(resolvePublishedFields(null).map(f => f.id)).toEqual(RENDER_ORDER)
    expect(resolvePublishedFields([]).map(f => f.id)).toEqual(RENDER_ORDER)
  })

  it('appends a legacy custom-only schema after the core block, never inside it', () => {
    // The regression this guards: reconcileFormFields sorts by `order`, so a
    // legacy field saved at order 0 would land between first_name and
    // last_name and silently reorder a form that is already live.
    const result = resolvePublishedFields([custom('obra', 0), custom('profesor', 1)])
    expect(result.map(f => f.id)).toEqual([...RENDER_ORDER, 'obra', 'profesor'])
    expect(result.map(f => f.order)).toEqual(result.map((_, i) => i))
  })

  it('honours the schema\'s own order once it declares core fields', () => {
    const stored = reconcileFormFields([
      { ...core('core.first_name'), order: 0 },
      custom('obra', 1),
      ...defaults
        .filter(f => f.id !== 'core.first_name')
        .map((f, i) => ({ ...f, order: i + 2 })),
    ])
    expect(resolvePublishedFields(stored).map(f => f.id)).toEqual([
      'core.first_name', 'core.last_name', 'core.birthdate', 'core.email',
      'obra', 'core.dni', 'core.country', 'core.phone',
    ])
  })

  it('keeps a hidden core field in the schema but out of the rendered form', () => {
    const stored = reconcileFormFields(
      defaults.map(f => (f.id === 'core.dni' ? { ...f, hidden: true, required: false } : f)),
    )
    const resolved = resolvePublishedFields(stored)
    expect(resolved.some(f => f.id === 'core.dni')).toBe(true)
    expect(visibleFields(resolved).some(f => f.id === 'core.dni')).toBe(false)
    // The irreducible three can never drop out of the rendered form.
    for (const id of IRREDUCIBLE_CORE_FIELD_IDS) {
      expect(visibleFields(resolved).some(f => f.id === id)).toBe(true)
    }
  })

  it('is idempotent on an already-resolved list', () => {
    const once = resolvePublishedFields([custom('obra', 0)])
    expect(resolvePublishedFields(once)).toEqual(once)
  })
})

// ─── The email is no longer hideable (KAN-65) ────────────────────────────────
//
// Hiding it used to be offered and used to do nothing: `enroll.post.ts` filled
// `participants.email` from the authenticated session whenever the body carried
// none, so a form that promised not to ask for the address stored it anyway.
// The option was withdrawn rather than left contradicting itself.

describe('core.email is irreducible', () => {
  it('cannot be hidden, and says so in Spanish', () => {
    const fields = defaults.map(f => (f.id === 'core.email' ? { ...f, hidden: true } : f))
    const issues = validateCoreFields(fields)
    expect(issues).toHaveLength(1)
    expect(issues[0]!.fieldId).toBe('core.email')
    expect(issues[0]!.message).toContain('no se puede ocultar')
  })

  it('cannot be made optional', () => {
    const fields = defaults.map(f => (
      f.id === 'core.email' ? { ...f, required: false, validation: { required: false } } : f
    ))
    const issues = validateCoreFields(fields)
    expect(issues).toHaveLength(1)
    expect(issues[0]!.fieldId).toBe('core.email')
    expect(issues[0]!.message).toContain('no puede marcarse como opcional')
  })

  it('cannot be dropped from a schema that declares core fields', () => {
    const fields = defaults.filter(f => f.id !== 'core.email')
    const issues = validateCoreFields(fields)
    expect(issues.map(i => i.fieldId)).toEqual(['core.email'])
    expect(issues[0]!.message).toContain('no se puede eliminar')
  })

  // The migration that is not a migration: production has published schemas
  // (contest "Prueba", v1-v3) storing `core.email` hidden and optional. They are
  // normalised on read, so no SQL had to touch them.
  it('heals a schema stored while it was still hideable', () => {
    const stored = defaults.map(f => (
      f.id === 'core.email'
        ? { ...f, hidden: true, required: false, validation: { required: false } }
        : f
    ))
    const healed = reconcileFormFields(stored)
    const email = healed.find(f => f.id === 'core.email')!

    expect(email.hidden).toBe(false)
    expect(email.required).toBe(true)
    expect(email.validation?.required).toBe(true)
    expect(visibleFields(healed).map(f => f.id)).toContain('core.email')
    expect(validateCoreFields(healed)).toEqual([])
  })

  it('comes back visible when a stored schema omitted it entirely', () => {
    const stored = defaults.filter(f => f.id !== 'core.email')
    const email = reconcileFormFields(stored).find(f => f.id === 'core.email')!
    expect(email.hidden).toBe(false)
    expect(email.required).toBe(true)
  })
})

// ─── The server side of the same rule ────────────────────────────────────────

describe('the enrolment body requires an email', () => {
  const body = {
    category_id: '11111111-1111-4111-8111-111111111111',
    first_name: 'Ada',
    last_name: 'Lovelace',
    birthdate: '1990-05-04',
    email: 'ada@example.com',
  }

  it('accepts a body that carries one', () => {
    expect(EnrollBodySchema.safeParse(body).success).toBe(true)
    expect(CheckoutEnrollmentSchema.safeParse(body).success).toBe(true)
  })

  // The hole KAN-65 closes: without this, a handcrafted request omitting the
  // key reached a handler that filled it in from the session.
  it('rejects a body that omits it', () => {
    const { email: _omitted, ...withoutEmail } = body
    for (const schema of [EnrollBodySchema, CheckoutEnrollmentSchema]) {
      const result = schema.safeParse(withoutEmail)
      expect(result.success).toBe(false)
      if (result.success) continue
      expect(result.error.issues.some(i => i.path[0] === 'email')).toBe(true)
    }
  })

  it('rejects an explicit null, which is what the page used to send', () => {
    expect(EnrollBodySchema.safeParse({ ...body, email: null }).success).toBe(false)
    expect(CheckoutEnrollmentSchema.safeParse({ ...body, email: null }).success).toBe(false)
  })

  it('still rejects a malformed address', () => {
    expect(EnrollBodySchema.safeParse({ ...body, email: 'no-arroba' }).success).toBe(false)
  })
})
