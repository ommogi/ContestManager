/**
 * Accounts of the demo organization, for the quick-login select. Development
 * only: callers must gate on the dev flag so this never reaches a production
 * bundle. `supabase/local/03_demo_users.sql` creates the same ones locally.
 */
export const DEMO_PASSWORD = 'Demo1234!'

export const DEMO_USERS = [
  { label: 'Fundació Coral Demo', sublabel: 'Organización', email: 'org@contestsaas.demo' },
  { label: 'Laia Serra', sublabel: 'Participante', email: 'participante@contestsaas.demo' },
  { label: 'Jordi Casals', sublabel: 'Jurado', email: 'jurado@contestsaas.demo' },
  { label: 'Montserrat Vila', sublabel: 'Jurado', email: 'juez1@contestsaas.demo' },
  { label: 'Albert Soler', sublabel: 'Jurado', email: 'juez2@contestsaas.demo' },
  { label: 'Núria Ferrer', sublabel: 'Jurado', email: 'juez3@contestsaas.demo' },
  { label: 'Pau Rovira', sublabel: 'Jurado', email: 'juez4@contestsaas.demo' },
] as const
