const viewport = (width, height) => Object.freeze({ width, height });
const pageCase = (name, route, width, height, state = 'page', evidenceRoute = route) =>
  Object.freeze({
    name,
    route,
    evidenceRoute,
    viewport: viewport(width, height),
    state,
    scenario: Object.freeze({}),
  });

export const VISUAL_CASES = Object.freeze([
  ...[390, 768, 1440, 3440].map(width =>
    pageCase(
      `home-${width}x${width === 768 ? 1024 : width === 3440 ? 1440 : width === 390 ? 844 : 900}`,
      '/',
      width,
      width === 768 ? 1024 : width === 3440 ? 1440 : width === 390 ? 844 : 900,
    ),
  ),
  ...[390, 768, 1440, 3440].map(width =>
    pageCase(
      `software-index-${width}x${width === 768 ? 1024 : width === 3440 ? 1440 : width === 390 ? 844 : 900}`,
      '/software',
      width,
      width === 768 ? 1024 : width === 3440 ? 1440 : width === 390 ? 844 : 900,
    ),
  ),
  ...[390, 768, 1440].map(width =>
    pageCase(
      `software-detail-${width}x${width === 768 ? 1024 : width === 390 ? 844 : 900}`,
      '/software/packlog',
      width,
      width === 768 ? 1024 : width === 390 ? 844 : 900,
    ),
  ),
  ...[390, 768, 1440, 3440].map(width =>
    pageCase(
      `about-${width}x${width === 768 ? 1024 : width === 3440 ? 1440 : width === 390 ? 844 : 900}`,
      '/contatti',
      width,
      width === 768 ? 1024 : width === 3440 ? 1440 : width === 390 ? 844 : 900,
    ),
  ),
  ...['map', 'album'].flatMap(state => [
    pageCase(
      `${state}-320x568`,
      '/fotografia',
      320,
      568,
      state,
      state === 'album' ? '/qa-photo-1' : '/fotografia',
    ),
    pageCase(
      `${state}-390x844`,
      '/fotografia',
      390,
      844,
      state,
      state === 'album' ? '/qa-photo-1' : '/fotografia',
    ),
    pageCase(
      `${state}-768x1024`,
      '/fotografia',
      768,
      1024,
      state,
      state === 'album' ? '/qa-photo-1' : '/fotografia',
    ),
    pageCase(
      `${state}-1440x900`,
      '/fotografia',
      1440,
      900,
      state,
      state === 'album' ? '/qa-photo-1' : '/fotografia',
    ),
    pageCase(
      `${state}-3440x1440`,
      '/fotografia',
      3440,
      1440,
      state,
      state === 'album' ? '/qa-photo-1' : '/fotografia',
    ),
  ]),
]);
