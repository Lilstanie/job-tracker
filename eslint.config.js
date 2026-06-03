import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      // Default to browser; server files override below.
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Allow `_foo` as an intentional discard for destructured/unused values
      // (e.g. `const { hasFresh: _hasFresh, ...rest } = obj`).
      'no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
        destructuredArrayIgnorePattern: '^_',
      }],
    },
  },
  {
    // Node-side code (Express server, classifier services, tests) needs
    // process / Buffer / __dirname etc. Without these globals, lint reports
    // false-positive `no-undef` errors on every server file.
    files: ['server/**/*.{js,jsx}', '**/*.test.{js,jsx}', 'vite.config.{js,ts}'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
])
