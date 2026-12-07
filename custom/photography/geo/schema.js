import { isValidAtlasFrame } from './projection.js';

function isPathList(value) {
  return Array.isArray(value) && value.every(path => typeof path === 'string');
}

function isLabelList(value) {
  return (
    Array.isArray(value) &&
    value.every(
      label =>
        label &&
        Number.isFinite(label.x) &&
        Number.isFinite(label.y) &&
        Number.isFinite(label.depth) &&
        label.depth > 0 &&
        typeof label.text === 'string',
    )
  );
}

// Depths written in the sea: optional, so a geometry generated before them still draws.
function isSoundingList(value) {
  return (
    value === undefined ||
    (Array.isArray(value) &&
      value.every(
        item =>
          item &&
          Number.isFinite(item.x) &&
          Number.isFinite(item.y) &&
          Number.isInteger(item.depth) &&
          item.depth > 0,
      ))
  );
}

/** True when `value` is a geometry file this atlas can draw (schemaVersion 1). */
export function isAtlasGeometry(value) {
  if (!value || value.schemaVersion !== 1 || typeof value !== 'object') return false;
  if (!isValidAtlasFrame(value.frame)) return false;
  const layersValid =
    ['landPaths', 'coastPaths', 'gridPaths', 'validWaterPaths'].every(key => isPathList(value[key])) &&
    Array.isArray(value.isobates) &&
    value.isobates.every(
      layer => layer && Number.isFinite(layer.depth) && layer.depth > 0 && isPathList(layer.paths),
    ) &&
    Array.isArray(value.depthBands) &&
    value.depthBands.every(
      layer => layer && Number.isFinite(layer.minDepth) && layer.minDepth > 0 && isPathList(layer.paths),
    );
  const labelsValid =
    Array.isArray(value.gridLabels) &&
    value.gridLabels.every(
      label =>
        label && Number.isFinite(label.x) && Number.isFinite(label.y) && typeof label.text === 'string',
    ) &&
    isLabelList(value.depthLabels) &&
    isSoundingList(value.soundings);
  const attributionValid =
    value.attribution &&
    typeof value.attribution.land === 'string' &&
    typeof value.attribution.bathymetry === 'string' &&
    Number.isFinite(value.attribution.stride);
  return layersValid && labelsValid && attributionValid;
}
