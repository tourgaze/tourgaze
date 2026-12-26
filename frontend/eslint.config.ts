import globals from 'globals'
import tseslint from 'typescript-eslint'
import pluginVue from 'eslint-plugin-vue'

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'target', '**/*.d.ts', '*.js', '*.mjs', 'src/types/schema.ts'] },
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts,vue}'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.worker },
      ecmaVersion: 2022,
      sourceType: 'module',
    },
  },
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
        sourceType: 'module',
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-require-imports': 'off',
      'vue/multi-word-component-names': 'off',
      'vue/html-indent': 'off',
      'vue/max-attributes-per-line': 'off',
      'vue/html-self-closing': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/multiline-html-element-content-newline': 'off',
      'vue/attributes-order': 'off',
      'vue/attribute-hyphenation': 'off',
      // Interface texts belong into src/i18n/locales/en.json (see CONTRIBUTING.md, Translations).
      'vue/no-bare-strings-in-template': ['error', {
        // units, symbols and names that are the same in every language
        allowlist: ['km', 'km/h', 'm', 'm/h', 'kg', 'bpm', 'rpm', 'W', 'kJ', 'kcal', 'VAM', '(TRIMP)', 'SHA-256', 'TourGaze', 'Garmin FIT SDK', 'tourgaze/tourgaze-testdata', 'Europe/Berlin', 'X:\\garmin\\activity', 'https://…/{z}/{x}/{y}.png', 'https://…/style.json', '2D', 'F2', 'v', '(', ')', '—', '*', '/', '%', '·', '@', '×', '✕', '✓', '⚠', '⌁', '→', '←', '↑↓', '↵', 'Δ', '🌧️', '⊙', '~', 'Z', '♥'],
        attributes: { '/.+/': ['title', 'aria-label', 'aria-placeholder', 'aria-roledescription', 'aria-valuetext', 'alt', 'placeholder', 'message', 'description', 'confirm-label', 'input-placeholder'] },
      }],
    },
  },
)
