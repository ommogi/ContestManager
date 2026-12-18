import { defineConfig, globalIgnores } from 'eslint/config'
import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // The API predates this lint setup and has no generated database types.
    files: ['server/**', 'shared/**', 'types/**'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  globalIgnores([
    '.next/**',
    'next-env.d.ts',
    'docs/**',
    'supabase/**',
    '.agents/**',
    // Vendored: Snapicon, shadcn/ui and uiarc components.
    'src/components/icons/**',
    'src/components/ui/**',
    'src/components/arc/**',
  ]),
])
