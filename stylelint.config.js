// Stylelint enforces one rule of the design system: colours live in token files.
// A component that needs a new colour adds a token instead of writing the value.
// Formatting is Prettier's job.
export default {
  // Until the dashboard merge, only custom/ is checked (see eslint.config.js).
  ignoreFiles: ['dist/**', 'node_modules/**', 'mockups/**', 'docs/**', 'coverage/**'],
  rules: {
    'color-no-invalid-hex': true,
    'color-no-hex': [true, { message: 'Colours belong in a token file: add a custom property there.' }],
    'color-named': ['never', { message: 'Colours belong in a token file: add a custom property there.' }],
    'function-disallowed-list': [['rgb', 'rgba', 'hsl', 'hsla'], {
      message: 'Colours belong in a token file: add a custom property there.',
    }],
  },
  overrides: [
    {
      // The token files themselves, and the example theme a fork copies.
      files: ['theme/tokens.css', 'src/dashboard/styles/tokens.css', 'custom.example/theme.css', '**/design-system/**/*.css'],
      rules: { 'color-no-hex': null, 'color-named': null, 'function-disallowed-list': null },
    },
  ],
};
