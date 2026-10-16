export const CLS_METRIC_VERSION = 'cls-session-windows-v1';

// Session window gap <1s and max length <5s follow Chromium's web-vitals algorithm.
// Source: https://github.com/GoogleChrome/web-vitals/blob/main/src/lib/LayoutShiftManager.ts
// This lab result covers only this observed page window, not CrUX, BFCache, or soft navigation.

export function summarizeSamples(samples) {
  if (!Array.isArray(samples)) return null;
  const values = samples.filter(Number.isFinite).sort((a, b) => a - b);
  if (!values.length) return null;
  const middle = Math.floor(values.length / 2);
  const median = values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
  return { median, min: values[0], max: values.at(-1), count: values.length };
}

export function calculateCls(entries) {
  if (!Array.isArray(entries)) return null;
  const wellFormed = entries.filter(entry => entry && Number.isFinite(entry.startTime)
    && Number.isFinite(entry.value) && entry.value >= 0);
  if (entries.length && !wellFormed.length) return null;
  const valid = wellFormed.filter(entry => !entry.hadRecentInput)
    .sort((a, b) => a.startTime - b.startTime);
  if (!valid.length) return 0;

  let windowStart = valid[0].startTime;
  let previousTime = valid[0].startTime;
  let windowScore = 0;
  let maximum = 0;
  for (const entry of valid) {
    if (entry.startTime - previousTime >= 1000 || entry.startTime - windowStart >= 5000) {
      maximum = Math.max(maximum, windowScore);
      windowStart = entry.startTime;
      windowScore = 0;
    }
    windowScore += entry.value;
    previousTime = entry.startTime;
  }
  return Math.max(maximum, windowScore);
}
