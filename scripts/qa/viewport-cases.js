const wideViewports = [
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 3440, height: 1440 },
];

export function createWideCases(routes) {
  const requestedRoutes = ['/', '/fotografia', '/software', '/about', '/qa-photo-1'];
  const routeByPath = new Map(routes.map(route => [route.path, route]));
  const missingRoutes = requestedRoutes.filter(route => !routeByPath.has(route));
  if (missingRoutes.length) throw new Error(`Wide QA routes are unavailable: ${missingRoutes.join(', ')}`);

  return wideViewports.flatMap(viewport =>
    requestedRoutes.map(route => ({
      viewport: { ...viewport },
      routeInfo: routeByPath.get(route),
      scenarioName: `wide-${route === '/' ? 'home' : route.slice(1).replaceAll('/', '-')}-${viewport.width}x${viewport.height}`,
      scenario: route === '/fotografia' ? { albumCount: 8, longAlbumTitles: true } : {},
    })),
  );
}

export function selectQaCases(cases, only) {
  if (only === null || only === undefined) return cases;
  if (!only.length) throw new Error('--only requires at least one QA scenario name');
  const selected = cases.filter(({ scenarioName }) => only.includes(scenarioName));
  if (!selected.length) throw new Error(`--only matched no QA scenarios: ${only.join(', ')}`);
  return selected;
}

export function readOptionValues(args, option) {
  const index = args.indexOf(option);
  if (index < 0) return null;
  const values = [];
  for (const value of args.slice(index + 1)) {
    if (value.startsWith('--')) break;
    values.push(value);
  }
  return values;
}
