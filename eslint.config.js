// Lint rules: correctness, React hooks and accessibility. Formatting is Prettier's job.
// Until the dashboard merge, only custom/ (the site's own code) is linted: the template's
// files are linted in the template, and reformatting them here would only add conflicts.
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';

export default [
  { ignores: ['**/*', '!custom/', '!custom/**', 'custom/**/generated/**'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node, ...globals.serviceworker },
    },
    settings: { react: { version: 'detect' } },
    plugins: { react, 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: {
      ...react.configs.flat.recommended.rules,
      ...react.configs.flat['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      'react/prop-types': 'off',
      // `role` is also a prop of our own components (StatusMessage), not only a DOM attribute.
      'jsx-a11y/aria-role': ['error', { ignoreNonDOM: true }],
      // React Compiler rules (react-hooks v7): reported, not blocking. The dashboard resets
      // a sheet's state in an effect when it opens and keeps the latest callback in a ref,
      // both deliberate; rewriting them is tracked as debt in the maintainers' roadmap.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'no-unused-vars': ['error', {
        argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true,
      }],
    },
  },
  {
    files: ['**/*.test.{js,jsx}', 'tests/**'],
    languageOptions: { globals: { ...globals.vitest } },
    rules: {
      // Test harnesses capture hook results in outer variables and render throwaway components.
      'react-hooks/globals': 'off',
      'react-hooks/refs': 'off',
      'react/display-name': 'off',
    },
  },
];
