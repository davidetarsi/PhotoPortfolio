export const albumComposition = Object.freeze({
  maxVisible: 5,
  // Albums on the chart when none is featured.
  fallbackVisible: 3,
  slots: Object.freeze([
    Object.freeze({ x: 0.22, y: 0.35 }),
    Object.freeze({ x: 0.72, y: 0.22 }),
    Object.freeze({ x: 0.62, y: 0.72 }),
    Object.freeze({ x: 0.4, y: 0.6 }),
    Object.freeze({ x: 0.85, y: 0.5 }),
  ]),
  gap: 8,
  focusMargin: 4,
});
