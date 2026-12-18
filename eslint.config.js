import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'dev-dist', 'node_modules'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Privacy rule (CLAUDE.md §3): never log decrypted data.
      'no-console': 'error',
      // Crypto rule (CLAUDE.md §3): only src/crypto may touch crypto.subtle.
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name='subtle'], MemberExpression[property.value='subtle']",
          message: 'crypto.subtle may only be used inside src/crypto/.',
        },
        {
          selector: "ObjectPattern > Property[key.name='subtle']",
          message: 'crypto.subtle may only be used inside src/crypto/.',
        },
      ],
    },
  },
  {
    files: ['src/crypto/**'],
    rules: { 'no-restricted-syntax': 'off' },
  },
)
