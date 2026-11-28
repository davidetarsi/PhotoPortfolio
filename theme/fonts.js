// Web fonts, in one place: the build adds them to every page — site, dashboard and
// custom pages. Keep the families in sync with --font-* in theme/tokens.css.
//
// Set ONE of the two:
// - stylesheet: fonts served by this site (theme/fonts.css, files from npm @fontsource).
//   Visitors' browsers never contact a third party. The default.
// - googleFontsUrl: fonts from Google Fonts. Every visit sends the visitor's IP to Google,
//   which in the EU needs a legal basis; the CSP then allows Google's two origins.
// Both empty loads no web fonts (the CSS falls back to the next font in the stack).
export const fonts = {
  stylesheet: '/theme/fonts.css',
  googleFontsUrl: '',
};
