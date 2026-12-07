const MAX_MERCATOR_LATITUDE = 85;
const FRAME_ROUNDING_FACTOR = 16;
const rad = degrees => (degrees * Math.PI) / 180;
const mercator = latitude => Math.log(Math.tan(Math.PI / 4 + rad(latitude) / 2));
// Serialized frame values can differ slightly when recomputed by another engine.
const sameDerivedNumber = (actual, expected) =>
  Number.isFinite(actual) &&
  Number.isFinite(expected) &&
  Math.abs(actual - expected) <=
    Number.EPSILON * Math.max(1, Math.abs(actual), Math.abs(expected)) * FRAME_ROUNDING_FACTOR;

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateBounds(bounds, width) {
  if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(isFiniteNumber)) {
    throw new TypeError('bounds must contain four finite numbers');
  }
  const [west, south, east, north] = bounds;
  if (west < -180 || east > 180 || west >= east || east - west >= 180) {
    throw new TypeError('bounds must be ordered and must not cross the antimeridian');
  }
  if (south <= -MAX_MERCATOR_LATITUDE || north >= MAX_MERCATOR_LATITUDE || south >= north) {
    throw new TypeError('bounds must be ordered and inside the supported Mercator latitude range');
  }
  if (!isFiniteNumber(width) || width <= 0) {
    throw new TypeError('width must be a positive finite number');
  }
}

function validateFrame(frame) {
  if (!frame) {
    throw new TypeError('frame is invalid');
  }
  validateBounds(frame.bounds, frame.width);
  const [west, south, east, north] = frame.bounds;
  const expectedScale = frame.width / rad(east - west);
  if (
    !sameDerivedNumber(frame.height, (mercator(north) - mercator(south)) * expectedScale) ||
    !sameDerivedNumber(frame.westRad, rad(west)) ||
    !sameDerivedNumber(frame.northMercator, mercator(north)) ||
    !sameDerivedNumber(frame.scale, expectedScale)
  )
    throw new TypeError('frame is invalid');
}

export function isValidAtlasFrame(frame) {
  try {
    validateFrame(frame);
    return true;
  } catch {
    return false;
  }
}

export function createAtlasFrame(bounds, width = 1200) {
  validateBounds(bounds, width);
  const [west, south, east, north] = bounds;
  const scale = width / rad(east - west);
  const height = (mercator(north) - mercator(south)) * scale;
  const frame = {
    bounds: Object.freeze([...bounds]),
    width,
    height,
    westRad: rad(west),
    northMercator: mercator(north),
    scale,
  };
  return Object.freeze(frame);
}

export function projectPosition(position, frame) {
  validateFrame(frame);
  if (!Array.isArray(position) || position.length !== 2 || !position.every(isFiniteNumber)) return null;
  const [longitude, latitude] = position;
  const [west, south, east, north] = frame.bounds;
  if (longitude < west || longitude > east || latitude < south || latitude > north) return null;

  return {
    x: (rad(longitude) - frame.westRad) * frame.scale,
    y: (frame.northMercator - mercator(latitude)) * frame.scale,
  };
}

export function fitAtlasViewport(viewport, frame, options = {}) {
  validateFrame(frame);
  const zoom = options.zoom ?? 1;
  const focus = options.focus;
  if (!isFiniteNumber(zoom) || zoom <= 0) throw new TypeError('zoom must be a positive finite number');
  let focusPoint = null;
  if (focus !== undefined) {
    focusPoint = projectPosition(focus, frame);
    if (!focusPoint) throw new TypeError('focus must be a valid position inside the frame');
  }
  // The area the zoom is measured on: by default the whole frame, or a part of it, so that
  // data reaching further than that part only fills taller or wider screens.
  // Measured in the frame's own pixels, so any part of it works.
  let fitFrame = frame;
  if (options.fitBounds !== undefined) {
    validateBounds(options.fitBounds, frame.width);
    const [west, south, east, north] = options.fitBounds;
    fitFrame = {
      width: rad(east - west) * frame.scale,
      height: (mercator(north) - mercator(south)) * frame.scale,
    };
  }
  if (
    !viewport ||
    !isFiniteNumber(viewport.width) ||
    !isFiniteNumber(viewport.height) ||
    viewport.width <= 0 ||
    viewport.height <= 0
  )
    return null;
  const scale = Math.min(viewport.width / fitFrame.width, viewport.height / fitFrame.height) * zoom;
  return {
    width: viewport.width,
    height: viewport.height,
    scale,
    offsetX: focusPoint
      ? viewport.width / 2 - focusPoint.x * scale
      : (viewport.width - frame.width * scale) / 2,
    offsetY: focusPoint
      ? viewport.height / 2 - focusPoint.y * scale
      : (viewport.height - frame.height * scale) / 2,
  };
}
