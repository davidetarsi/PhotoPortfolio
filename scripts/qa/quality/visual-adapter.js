import { VISUAL_CASES } from '../visual/cases.js';

const STATUSES = new Set(['PASS', 'FAIL', 'BLOCKED', 'UNVERIFIED', 'CANCELLED', 'NOT_RUN']);
const reasonFor = (item, fallback) =>
  typeof item?.reason === 'string' && item.reason.trim() ? item.reason : fallback;

export function observationsFromVisual({ report, catalog, suiteOutcome = null }) {
  if (!catalog || !Array.isArray(catalog.checks)) return [];
  const checks = catalog.checks.filter(check => check.sourceSuite === 'visual');
  const observations = [];
  for (const check of checks) {
    const geometryMatch = /^geometry@(\d+)x(\d+):(.+)$/.exec(check.sourceCase);
    const name = geometryMatch ? geometryMatch[3] : check.sourceCase;
    const visualCase = VISUAL_CASES.find(item => item.name === name);
    const evidenceRoute = visualCase?.evidenceRoute ?? visualCase?.route;
    if (
      !visualCase ||
      evidenceRoute !== check.route ||
      visualCase.state !== check.state ||
      (geometryMatch
        ? visualCase.viewport.width !== Number(geometryMatch[1]) ||
          visualCase.viewport.height !== Number(geometryMatch[2])
        : false)
    ) {
      for (const engine of check.engines)
        observations.push({
          checkId: check.id,
          engine,
          status: 'UNVERIFIED',
          reason: 'Catalog case does not map to an exact visual route, state and viewport',
          evidencePaths: [],
          metrics: null,
        });
      continue;
    }
    for (const engine of check.engines) {
      const evidence = geometryMatch ? report?.geometry : report?.cases;
      const matches = Array.isArray(evidence)
        ? evidence.filter(item => item?.engine === engine && item?.name === name)
        : [];
      const path = `visual/report.json`;
      const validReport =
        report?.schemaVersion === 1 &&
        ['capture', 'compare'].includes(report.mode) &&
        ['PASS', 'FAIL', 'UNVERIFIED', 'CAPTURED'].includes(report.result);
      if (matches.length !== 1) {
        observations.push({
          checkId: check.id,
          engine,
          status: 'UNVERIFIED',
          reason: matches.length
            ? 'Duplicate visual evidence for engine and case'
            : 'Visual evidence is missing for exact engine and case',
          evidencePaths: [],
          metrics: null,
        });
        continue;
      }
      const item = matches[0];
      if (geometryMatch) {
        const box = item.boundingBox;
        const measurement =
          validReport &&
          item.route === evidenceRoute &&
          item.state === visualCase.state &&
          item.viewport?.width === visualCase.viewport.width &&
          item.viewport?.height === visualCase.viewport.height &&
          item.document &&
          Number.isFinite(item.document.clientWidth) &&
          item.document.clientWidth > 0 &&
          item.document.clientWidth <= visualCase.viewport.width &&
          Number.isFinite(item.document.scrollWidth) &&
          item.document.scrollWidth >= item.document.clientWidth &&
          Number.isFinite(item.document.scrollHeight) &&
          item.document.scrollHeight > 0 &&
          box &&
          ['x', 'y', 'width', 'height'].every(key => Number.isFinite(box[key])) &&
          box.width > 0 &&
          box.height > 0;
        const suitePassed = suiteOutcome
          ? !suiteOutcome.timedOut &&
            ((suiteOutcome.status === 'PASS' && suiteOutcome.exitCode === 0 && report?.result === 'PASS') ||
              (suiteOutcome.status === 'UNVERIFIED' &&
                suiteOutcome.exitCode === 3 &&
                report?.mode === 'capture' &&
                report?.result === 'CAPTURED'))
          : ['PASS', 'CAPTURED'].includes(report?.result);
        let status =
          item.status === 'FAIL' && measurement
            ? 'FAIL'
            : item.status === 'BLOCKED' || item.status === 'CANCELLED' || item.status === 'NOT_RUN'
              ? item.status
              : 'UNVERIFIED';
        if (measurement && item.status === 'PASS' && suitePassed) {
          status =
            item.document.scrollWidth > item.document.clientWidth ||
            item.document.scrollWidth > visualCase.viewport.width
              ? 'FAIL'
              : 'PASS';
        }
        if (measurement && item.status === 'FAIL') status = 'FAIL';
        observations.push({
          checkId: check.id,
          engine,
          status,
          reason:
            status === 'PASS'
              ? null
              : reasonFor(
                  item,
                  status === 'FAIL'
                    ? 'Measured document width exceeds the viewport or geometry check failed'
                    : !suitePassed
                      ? 'Visual suite did not finish successfully'
                      : 'Browser geometry measurement is missing or malformed',
                ),
          evidencePaths: measurement ? [path] : [],
          metrics: measurement ? { ...item.document, viewport: item.viewport, boundingBox: box } : null,
        });
        continue;
      }
      const currentSuitePassed = suiteOutcome
        ? suiteOutcome.status === 'PASS' && suiteOutcome.exitCode === 0 && !suiteOutcome.timedOut
        : true;
      const comparable =
        validReport &&
        report?.mode === 'compare' &&
        report?.result === 'PASS' &&
        report?.baselineApproved === true &&
        report.baselineEnvironmentId === report.environmentId &&
        typeof report?.environmentId === 'string' &&
        report.environmentId.trim() &&
        typeof report?.fonts?.digest === 'string' &&
        report.fonts.digest.trim() &&
        typeof report?.browserBuilds?.[engine] === 'string' &&
        report.browserBuilds[engine].trim();
      const status =
        item.status === 'FAIL'
          ? 'FAIL'
          : item.status === 'BLOCKED' || item.status === 'CANCELLED'
            ? item.status
            : item.status === 'UNVERIFIED' || item.status === 'NOT_RUN'
              ? item.status
              : item.status === 'PASS' && comparable && currentSuitePassed
                ? 'PASS'
                : 'UNVERIFIED';
      observations.push({
        checkId: check.id,
        engine,
        status,
        reason:
          status === 'PASS'
            ? null
            : reasonFor(
                item,
                status === 'UNVERIFIED'
                  ? 'Approved comparable baseline or successful visual suite is unavailable'
                  : 'Visual evidence did not pass',
              ),
        evidencePaths: status === 'PASS' || status === 'FAIL' ? [path] : [],
        metrics: null,
      });
    }
  }
  return observations;
}
