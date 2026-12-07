// Wider than the framed area (atlasMapViewConfig.fitBounds) to the north and south, so the chart
// reaches the top and bottom of tall phone screens without moving.
const bounds = Object.freeze([11.5, 41.5, 16, 46]);
const depthThresholds = Object.freeze([20, 50, 100, 200]);

export const atlasMapConfig = Object.freeze({
  id: 'adriatic-marche',
  bounds,
  width: 1200,
  gridStep: 0.5,
  depthThresholds,
});

// Renderer-only framing. Kept separate so atlas generation retains its source bounds and fit.
export const atlasMapViewConfig = Object.freeze({
  zoom: 2,
  focus: Object.freeze([13.9, 43.82]),
  // The zoom is measured on the area the chart was framed on (07/12/2026), not on the data.
  fitBounds: Object.freeze([11.5, 42, 16, 45]),
});
