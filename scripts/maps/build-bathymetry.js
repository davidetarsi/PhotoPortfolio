import { validateBathymetryGrid } from './bathymetry-source.js';
import { contours } from 'd3-contour';

function validateThresholds(thresholds) {
  if (
    !Array.isArray(thresholds) ||
    thresholds.length === 0 ||
    !thresholds.every(value => Number.isFinite(value) && value > 0) ||
    new Set(thresholds).size !== thresholds.length
  ) {
    throw new TypeError('thresholds must be unique positive finite depths');
  }
  return [...thresholds].sort((a, b) => a - b);
}

function segmentPath(a, b) {
  if (!a || !b) return '';
  return `M${a[0].toFixed(3)},${a[1].toFixed(3)}L${b[0].toFixed(3)},${b[1].toFixed(3)}`;
}

function interpolate(a, b, threshold, frame) {
  if (a.depth === b.depth) return null;
  const ratio = (threshold - a.depth) / (b.depth - a.depth);
  if (ratio < 0 || ratio > 1) return null;
  const longitude = a.longitude + ratio * (b.longitude - a.longitude);
  const latitude = a.latitude + ratio * (b.latitude - a.latitude);
  return [
    ((longitude * Math.PI) / 180 - frame.westRad) * frame.scale,
    (frame.northMercator - Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360))) * frame.scale,
  ];
}

function simplify(points, tolerance = 0.5) {
  if (points.length <= 2) return points;
  const first = points[0];
  const last = points.at(-1);
  let max = tolerance;
  let index = -1;
  for (let i = 1; i < points.length - 1; i += 1) {
    const dx = last[0] - first[0];
    const dy = last[1] - first[1];
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared
      ? Math.max(
          0,
          Math.min(1, ((points[i][0] - first[0]) * dx + (points[i][1] - first[1]) * dy) / lengthSquared),
        )
      : 0;
    const distance = Math.hypot(points[i][0] - first[0] - t * dx, points[i][1] - first[1] - t * dy);
    if (distance > max) {
      max = distance;
      index = i;
    }
  }
  if (index < 0) return [first, last];
  return [
    ...simplify(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplify(points.slice(index), tolerance),
  ];
}

function joinSegments(paths) {
  const lines = [];
  const unused = new Set(paths.map((path, index) => ({ path, index })).map(({ index }) => index));
  const endpoints = paths.map(
    path => path.match(/-?\d+\.\d+,-?\d+\.\d+/g)?.map(pair => pair.split(',').map(Number)) ?? [],
  );
  const key = ([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`;
  const byPoint = new Map();
  endpoints.forEach(([a, b], index) => {
    for (const point of [a, b]) {
      const entries = byPoint.get(key(point)) ?? [];
      entries.push(index);
      byPoint.set(key(point), entries);
    }
  });
  while (unused.size) {
    const seed = unused.values().next().value;
    unused.delete(seed);
    let line = [...endpoints[seed]];
    let extended = true;
    while (extended) {
      extended = false;
      for (const atStart of [true, false]) {
        const point = atStart ? line[0] : line.at(-1);
        const next = (byPoint.get(key(point)) ?? []).find(candidate => unused.has(candidate));
        if (next === undefined) continue;
        unused.delete(next);
        const [a, b] = endpoints[next];
        const other = key(a) === key(point) ? b : a;
        if (atStart) line.unshift(other);
        else line.push(other);
        extended = true;
        break;
      }
    }
    line = simplify(line);
    if (line.length > 1) lines.push(`M${line.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join('L')}`);
  }
  return lines;
}

function labelForLine(depth, path) {
  const points = path.match(/-?\d+\.\d+,-?\d+\.\d+/g)?.map(pair => pair.split(',').map(Number)) ?? [];
  if (points.length < 2) return null;
  const lengths = points
    .slice(1)
    .map((point, index) => Math.hypot(point[0] - points[index][0], point[1] - points[index][1]));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  if (total < 80) return null;
  let distance = total / 2;
  for (let index = 0; index < lengths.length; index += 1) {
    if (distance <= lengths[index]) {
      const ratio = distance / lengths[index];
      return {
        depth,
        x: points[index][0] + ratio * (points[index + 1][0] - points[index][0]),
        y: points[index][1] + ratio * (points[index + 1][1] - points[index][1]),
        text: `${depth} m`,
      };
    }
    distance -= lengths[index];
  }
  return null;
}

function polygonPaths(geometry, grid, frame, cellCenters = false) {
  return geometry.coordinates.flatMap(polygon => {
    const rings = polygon
      .map(ring => {
        const projected = ring
          .map(([x, y]) => {
            const longitude =
              grid.longitudes[0] + (x - (cellCenters ? 0 : 0.5)) * (grid.longitudes[1] - grid.longitudes[0]);
            const latitude =
              grid.latitudes[0] + (y - (cellCenters ? 0 : 0.5)) * (grid.latitudes[1] - grid.latitudes[0]);
            return [
              ((longitude * Math.PI) / 180 - frame.westRad) * frame.scale,
              (frame.northMercator - Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360))) *
                frame.scale,
            ];
          })
          .filter(Boolean);
        const simplified = simplify(projected);
        return simplified.length >= 3
          ? `${simplified.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(3)},${y.toFixed(3)}`).join('')}Z`
          : '';
      })
      .filter(Boolean);
    return rings.length ? [rings.join('')] : [];
  });
}

/** Every how many grid nodes a depth is written on the chart, along rows and columns. */
export const SOUNDING_STRIDE = 22;

export function buildBathymetryLayers({
  grid,
  frame,
  thresholds,
  isLand = () => false,
  soundingStride = SOUNDING_STRIDE,
}) {
  validateBathymetryGrid(grid);
  const depths = validateThresholds(thresholds);
  if (typeof isLand !== 'function') throw new TypeError('isLand must be a function');
  const isobates = depths.map(depth => ({ depth, paths: [] }));
  const depthBands = depths.map(minDepth => ({ minDepth, paths: [] }));
  const validWater = Array(grid.columns * grid.rows).fill(null);
  const depthValues = Array(grid.columns * grid.rows).fill(null);
  const vertices = Array(grid.columns * grid.rows);
  const getVertex = (column, row) => {
    const index = row * grid.columns + column;
    if (vertices[index] !== undefined) return vertices[index];
    const elevation = grid.elevation[index];
    if (elevation === null || elevation >= 0) return (vertices[index] = null);
    const longitude = grid.longitudes[column];
    const latitude = grid.latitudes[row];
    if (isLand(longitude, latitude)) return (vertices[index] = null);
    validWater[index] = 1;
    depthValues[index] = -elevation;
    const projected = {
      x: ((longitude * Math.PI) / 180 - frame.westRad) * frame.scale,
      y: (frame.northMercator - Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360))) * frame.scale,
    };
    return (vertices[index] = { ...projected, depth: -elevation, longitude, latitude });
  };

  for (let row = 0; row < grid.rows; row += 1) {
    for (let column = 0; column < grid.columns; column += 1) getVertex(column, row);
  }
  // Depths written in the sea, as on a printed chart: one node every `soundingStride`,
  // alternate rows shifted by half a step and each node nudged by a fixed amount (up to a
  // third of the step), so they read as soundings rather than a grid.
  const soundings = [];
  const reach = Math.floor(soundingStride / 3);
  const nudge = (row, column, salt) => {
    if (!reach) return 0;
    const hash = (Math.imul(row + 1, 73856093) ^ Math.imul(column + 1, 19349663) ^ salt) >>> 0;
    return (hash % (2 * reach + 1)) - reach;
  };
  for (let row = 0, line = 0; row < grid.rows; row += soundingStride, line += 1) {
    const shift = line % 2 ? Math.floor(soundingStride / 2) : 0;
    for (let column = shift; column < grid.columns; column += soundingStride) {
      const r = Math.min(grid.rows - 1, Math.max(0, row + nudge(row, column, 0x9e37)));
      const c = Math.min(grid.columns - 1, Math.max(0, column + nudge(row, column, 0x85eb)));
      const vertex = getVertex(c, r);
      const depth = vertex && Math.round(vertex.depth);
      if (depth >= 1)
        soundings.push({ x: Math.round(vertex.x * 10) / 10, y: Math.round(vertex.y * 10) / 10, depth });
    }
  }
  const cellValues = Array((grid.columns - 1) * (grid.rows - 1)).fill(null);
  for (let row = 0; row < grid.rows - 1; row += 1) {
    for (let column = 0; column < grid.columns - 1; column += 1) {
      const corners = [
        row * grid.columns + column,
        row * grid.columns + column + 1,
        (row + 1) * grid.columns + column + 1,
        (row + 1) * grid.columns + column,
      ];
      if (corners.every(index => validWater[index] === 1)) cellValues[row * (grid.columns - 1) + column] = 1;
    }
  }
  const maskGeometry = contours()
    .size([grid.columns - 1, grid.rows - 1])
    .thresholds([0.5])(cellValues)[0];
  const validWaterPaths = polygonPaths(maskGeometry, grid, frame, true);
  const bandGeometries = contours().size([grid.columns, grid.rows]).thresholds(depths)(depthValues);
  for (const geometry of bandGeometries) {
    const paths = polygonPaths(geometry, grid, frame);
    if (paths.length) depthBands.find(band => band.minDepth === geometry.value).paths = paths;
  }

  for (let row = 0; row < grid.rows - 1; row += 1) {
    for (let column = 0; column < grid.columns - 1; column += 1) {
      const vertices = [
        getVertex(column, row),
        getVertex(column + 1, row),
        getVertex(column + 1, row + 1),
        getVertex(column, row + 1),
      ];
      if (vertices.some(vertex => !vertex)) continue;
      for (const threshold of depths) {
        const crossings = [];
        for (let edge = 0; edge < vertices.length; edge += 1) {
          const point = interpolate(vertices[edge], vertices[(edge + 1) % vertices.length], threshold, frame);
          if (point) crossings.push({ edge, point });
        }
        const add = (first, second) => {
          if (first && second && Math.hypot(first[0] - second[0], first[1] - second[1]) >= 1e-7) {
            isobates.find(line => line.depth === threshold).paths.push(segmentPath(first, second));
          }
        };
        if (crossings.length === 2) add(crossings[0].point, crossings[1].point);
        else if (crossings.length === 4) {
          // Asymptotic decider for alternating high/low corners. Exact ties are
          // resolved by a fixed edge pairing, independent of traversal order.
          const offsets = vertices.map(({ depth }) => depth - threshold);
          const determinant = offsets[0] * offsets[2] - offsets[1] * offsets[3];
          const byEdge = new Map(crossings.map(({ edge, point }) => [edge, point]));
          const pairs =
            determinant >= 0
              ? [
                  [0, 1],
                  [2, 3],
                ]
              : [
                  [0, 3],
                  [1, 2],
                ];
          for (const [first, second] of pairs) add(byEdge.get(first), byEdge.get(second));
        }
      }
    }
  }
  const joinedIsobates = isobates
    .map(line => ({ ...line, paths: joinSegments(line.paths) }))
    .filter(line => line.paths.length > 0);
  const depthLabels = joinedIsobates
    .map(
      line =>
        line.paths
          .map(path => labelForLine(line.depth, path))
          .filter(Boolean)
          .sort((a, b) => b.x - a.x)[0],
    )
    .filter(Boolean);
  return {
    isobates: joinedIsobates,
    depthBands: depthBands.filter(band => band.paths.length > 0),
    validWaterPaths,
    depthLabels,
    soundings,
  };
}
