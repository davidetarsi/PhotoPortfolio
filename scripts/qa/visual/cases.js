const viewport = (width, height) => Object.freeze({ width, height });
const pageCase = (name, route, width, height, state = 'page') => Object.freeze({
  name,
  route,
  viewport: viewport(width, height),
  state,
  scenario: Object.freeze({}),
});

export const VISUAL_CASES = Object.freeze([
  pageCase('home-390x844', '/', 390, 844),
  pageCase('home-1440x900', '/', 1440, 900),
  pageCase('about-390x844', '/about', 390, 844),
  pageCase('about-1440x900', '/about', 1440, 900),
  pageCase('map-390x844', '/fotografia', 390, 844, 'map'),
  pageCase('map-1440x900', '/fotografia', 1440, 900, 'map'),
  pageCase('album-390x844', '/fotografia', 390, 844, 'album'),
  pageCase('album-1440x900', '/fotografia', 1440, 900, 'album'),
  pageCase('map-320x568', '/fotografia', 320, 568, 'map'),
  pageCase('map-3440x1440', '/fotografia', 3440, 1440, 'map'),
]);
