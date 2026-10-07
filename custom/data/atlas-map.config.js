const bounds = Object.freeze([11.5, 42, 16, 45]);
const depthThresholds = Object.freeze([20, 50, 100, 200]);

export const atlasMapConfig = Object.freeze({
  id: 'adriatic-marche',
  bounds,
  width: 1200,
  gridStep: 0.5,
  depthThresholds,
});

// Renderer-only framing. Kept separate so atlas generation retains its source bounds and fit.
export const atlasMapViewConfig = Object.freeze({ zoom: 2, focus: Object.freeze([13.5, 43.62]) });
