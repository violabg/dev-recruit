import nextVitals from 'eslint-config-next/core-web-vitals'
import oracles from '@tanstack/eslint-plugin-oracles'
import { defineConfig, globalIgnores } from 'eslint/config'

const eslintConfig = defineConfig([
  ...nextVitals,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'lib/prisma/**',
    'next-env.d.ts',
    // Generated files
    'coverage/**',
    'env.d.ts',
    // Agentic system (runtime, records, sessions)
    'agentic-system/**',
    'agentic-system-maintenance/**',
    'agentic-system-sessions/**',
    // Video presentation: static page served at /presentazione, and its tools
    'presentazione-video/**',
    'public/presentazione/**',
  ]),
  // Oracle tests (@tanstack/oracles): the rules for oracle files, and the
  // probe form in production source, which lives outside src/ here
  oracles.configs.recommended,
  oracles.configs.production,
  {
    files: ['{app,components,hooks,lib}/**/*.{ts,tsx}'],
    ignores: ['lib/prisma/**'],
    plugins: { oracle: oracles },
    rules: {
      'oracle/no-oracle-disable': 'error',
      'oracle/probe-form': 'error',
    },
  },
])

export default eslintConfig
