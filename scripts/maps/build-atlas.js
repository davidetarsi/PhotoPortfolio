import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { geoMercator, geoPath } from 'd3-geo';
import { atlasMapConfig } from '../../custom/data/atlas-map.config.js';
import { createAtlasFrame } from '../../custom/photography/geo/projection.js';
import { readVerifiedBathymetry } from './bathymetry-source.js';
import { readVerifiedGeoJson } from './source-provenance.js';
import { buildBathymetryLayers } from './build-bathymetry.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const dataDir = resolve(here, 'data');
const outputPath = resolve(root, 'custom/photography/geo/generated/atlas-geometry.json');
const landFile = resolve(dataDir, 'ne_10m_land.geojson.gz');
const coastlineFile = resolve(dataDir, 'ne_10m_coastline.geojson.gz');
const gridFile = resolve(dataDir, 'bathymetry-grid.json.gz');
const manifest = JSON.parse(await readFile(resolve(dataDir, 'source.json'), 'utf8'));

function sourceRecord(fileName) {
  const record = manifest.files.find(file => file.fileName === fileName);
  if (!record?.sha256) throw new Error(`source manifest is missing ${fileName}`);
  return record;
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function geometryBounds(geometry) {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  const visit = value => {
    if (Array.isArray(value) && typeof value[0] === 'number') {
      west = Math.min(west, value[0]);
      east = Math.max(east, value[0]);
      south = Math.min(south, value[1]);
      north = Math.max(north, value[1]);
    } else if (Array.isArray(value)) value.forEach(visit);
  };
  visit(geometry?.coordinates);
  return [west, south, east, north];
}

function intersects(bounds, [west, south, east, north]) {
  return bounds[0] <= east && bounds[2] >= west && bounds[1] <= north && bounds[3] >= south;
}

function normalizeRing(ring, clockwise) {
  let area = 0;
  for (let index = 0; index < ring.length - 1; index += 1) {
    area += ring[index][0] * ring[index + 1][1] - ring[index + 1][0] * ring[index][1];
  }
  const isClockwise = area < 0;
  return isClockwise === clockwise ? ring : [...ring].reverse();
}

function normalizeGeometry(geometry) {
  if (geometry.type === 'Polygon') {
    return {
      ...geometry,
      coordinates: geometry.coordinates.map((ring, index) => normalizeRing(ring, index === 0)),
    };
  }
  if (geometry.type === 'MultiPolygon') {
    return {
      ...geometry,
      coordinates: geometry.coordinates.map(polygon =>
        polygon.map((ring, index) => normalizeRing(ring, index === 0)),
      ),
    };
  }
  return geometry;
}

function simplifyPoints(points, tolerance) {
  if (points.length <= 2) return points;
  const first = points[0];
  const last = points.at(-1);
  let farthest = tolerance;
  let index = -1;
  for (let i = 1; i < points.length - 1; i += 1) {
    const dx = last[0] - first[0];
    const dy = last[1] - first[1];
    const length = dx * dx + dy * dy;
    const t = length
      ? Math.max(0, Math.min(1, ((points[i][0] - first[0]) * dx + (points[i][1] - first[1]) * dy) / length))
      : 0;
    const deviation = Math.hypot(points[i][0] - first[0] - t * dx, points[i][1] - first[1] - t * dy);
    if (deviation > farthest) {
      farthest = deviation;
      index = i;
    }
  }
  if (index < 0) return [first, last];
  return [
    ...simplifyPoints(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplifyPoints(points.slice(index), tolerance),
  ];
}

function projectCoordinate([longitude, latitude], frame) {
  return [
    ((longitude * Math.PI) / 180 - frame.westRad) * frame.scale,
    (frame.northMercator - Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360))) * frame.scale,
  ];
}

function signedArea(ring) {
  let area = 0;
  for (let index = 0; index < ring.length - 1; index += 1)
    area += ring[index][0] * ring[index + 1][1] - ring[index + 1][0] * ring[index][1];
  return area / 2;
}

function simplifyRing(ring, frame) {
  const points = ring.slice(0, -1);
  if (points.length < 5) return ring;
  const projected = points.map(point => projectCoordinate(point, frame));
  let opposite = 1;
  let maximum = -1;
  for (let index = 1; index < projected.length; index += 1) {
    const distance = Math.hypot(projected[index][0] - projected[0][0], projected[index][1] - projected[0][1]);
    if (distance > maximum) {
      maximum = distance;
      opposite = index;
    }
  }
  const firstArc = projected.slice(0, opposite + 1);
  const secondArc = [...projected.slice(opposite), projected[0]];
  const kept = [
    ...simplifyPoints(firstArc, 0.5).slice(0, -1),
    ...simplifyPoints(secondArc, 0.5).slice(0, -1),
  ];
  if (kept.length < 3) return ring;
  const originalArea = signedArea([...projected, projected[0]]);
  const simplifiedArea = signedArea([...kept, kept[0]]);
  if (
    Math.sign(originalArea) !== Math.sign(simplifiedArea) ||
    Math.abs(simplifiedArea) < 0.25 ||
    Math.abs(simplifiedArea) < Math.abs(originalArea) * 0.01
  )
    return ring;
  const originalByPoint = new Map(
    projected.map((point, index) => [`${point[0]}:${point[1]}`, points[index]]),
  );
  const simplified = kept.map(point => originalByPoint.get(`${point[0]}:${point[1]}`));
  return simplified.every(Boolean) ? [...simplified, simplified[0]] : ring;
}

function simplifyGeometry(geometry, frame) {
  if (geometry.type === 'Polygon')
    return { ...geometry, coordinates: geometry.coordinates.map(ring => simplifyRing(ring, frame)) };
  if (geometry.type === 'MultiPolygon')
    return {
      ...geometry,
      coordinates: geometry.coordinates.map(polygon => polygon.map(ring => simplifyRing(ring, frame))),
    };
  if (geometry.type === 'LineString')
    return {
      ...geometry,
      coordinates: simplifyPoints(
        geometry.coordinates.map(point => projectCoordinate(point, frame)),
        0.5,
      ).map(point => {
        const index = geometry.coordinates.findIndex(coordinate => {
          const projected = projectCoordinate(coordinate, frame);
          return projected[0] === point[0] && projected[1] === point[1];
        });
        return geometry.coordinates[index];
      }),
    };
  if (geometry.type === 'MultiLineString')
    return {
      ...geometry,
      coordinates: geometry.coordinates.map(
        line => simplifyGeometry({ type: 'LineString', coordinates: line }, frame).coordinates,
      ),
    };
  return geometry;
}

function pointInRing([longitude, latitude], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > latitude !== yj > latitude && longitude < ((xj - xi) * (latitude - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}

function pointInPolygon(point, rings) {
  return pointInRing(point, rings[0]) && !rings.slice(1).some(hole => pointInRing(point, hole));
}

function projectFactory(frame) {
  const projection = geoMercator()
    .scale(frame.scale)
    .translate([-frame.westRad * frame.scale, frame.northMercator * frame.scale])
    .clipExtent([
      [0, 0],
      [frame.width, frame.height],
    ])
    .precision(0.5);
  return geoPath(projection).digits(3);
}

function gridArtwork(frame, path, step) {
  const [west, south, east, north] = frame.bounds;
  const lines = [];
  const labels = [];
  const firstLongitude = Math.ceil(west / step) * step;
  for (let longitude = firstLongitude; longitude <= east + 1e-8; longitude += step) {
    const geo = {
      type: 'LineString',
      coordinates: [
        [longitude, south - 0.01],
        [longitude, north + 0.01],
      ],
    };
    const d = path(geo);
    if (d) lines.push(d);
    labels.push({
      text: `${longitude.toFixed(1)}°E`,
      x: ((longitude - west) / (east - west)) * frame.width,
      y: frame.height - 3,
    });
  }
  const firstLatitude = Math.ceil(south / step) * step;
  for (let latitude = firstLatitude; latitude <= north + 1e-8; latitude += step) {
    const geo = {
      type: 'LineString',
      coordinates: [
        [west - 0.01, latitude],
        [east + 0.01, latitude],
      ],
    };
    const d = path(geo);
    if (d) lines.push(d);
    labels.push({
      text: `${latitude.toFixed(1)}°N`,
      x: 3,
      y: (frame.northMercator - Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360))) * frame.scale,
    });
  }
  return { lines, labels };
}

export function buildAtlasGeometry({ land, coastline, bathymetry, config, provenance }) {
  const bounds = config?.bounds;
  if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(Number.isFinite))
    throw new TypeError('config.bounds must be four finite values');
  const frame = createAtlasFrame(bounds, config.width ?? 1200);
  const path = projectFactory(frame);
  const landFeatures = land.features.filter(
    feature => feature.geometry && intersects(geometryBounds(feature.geometry), bounds),
  );
  const normalizedLand = {
    type: 'FeatureCollection',
    features: landFeatures.map(feature => ({
      ...feature,
      geometry: simplifyGeometry(normalizeGeometry(feature.geometry), frame),
    })),
  };
  const landPaths = normalizedLand.features.map(feature => path(feature)).filter(Boolean);
  const coastPaths = coastline.features
    .filter(feature => feature.geometry && intersects(geometryBounds(feature.geometry), bounds))
    .map(feature => path({ ...feature, geometry: simplifyGeometry(feature.geometry, frame) }))
    .filter(Boolean);
  const landCandidates = normalizedLand.features.flatMap(feature => {
    const polygons =
      feature.geometry.type === 'Polygon'
        ? [feature.geometry.coordinates]
        : feature.geometry.type === 'MultiPolygon'
          ? feature.geometry.coordinates
          : [];
    return polygons
      .map(coordinates => ({
        rings: coordinates,
        bounds: geometryBounds({ coordinates }),
      }))
      .filter(({ bounds: polygonBounds }) => intersects(polygonBounds, bounds));
  });
  const [west, south, east, north] = bounds;
  const landBuckets = new Map();
  for (const candidate of landCandidates) {
    const [w, s, e, n] = candidate.bounds;
    for (
      let longitude = Math.max(Math.floor(west), Math.floor(w));
      longitude <= Math.min(Math.floor(east), Math.floor(e));
      longitude += 1
    ) {
      for (
        let latitude = Math.max(Math.floor(south), Math.floor(s));
        latitude <= Math.min(Math.floor(north), Math.floor(n));
        latitude += 1
      ) {
        const key = `${longitude}:${latitude}`;
        const bucket = landBuckets.get(key) ?? [];
        bucket.push(candidate);
        landBuckets.set(key, bucket);
      }
    }
  }
  const isLand = (longitude, latitude) =>
    (landBuckets.get(`${Math.floor(longitude)}:${Math.floor(latitude)}`) ?? []).some(
      ({ rings, bounds: [w, s, e, n] }) =>
        longitude >= w &&
        longitude <= e &&
        latitude >= s &&
        latitude <= n &&
        pointInPolygon([longitude, latitude], rings),
    );
  const bathymetryLayers = Number.isSafeInteger(bathymetry?.columns)
    ? buildBathymetryLayers({ grid: bathymetry, frame, thresholds: config.depthThresholds, isLand })
    : bathymetry;
  const grid = gridArtwork(frame, path, config.gridStep ?? 0.5);
  return {
    schemaVersion: 1,
    frame,
    landPaths,
    coastPaths,
    gridPaths: grid.lines,
    gridLabels: grid.labels,
    ...bathymetryLayers,
    attribution: {
      land: 'Made with Natural Earth. Scala cartografica 1:10m; geometria generalizzata.',
      bathymetry:
        'EMODnet Digital Bathymetry DTM 2024, elevation in metri rispetto a LAT. Modello interpolato, non per navigazione o sicurezza in mare.',
      stride: provenance.stride,
    },
    sourceHashes: { ...provenance.sourceHashes },
  };
}

async function generate() {
  const landRecord = sourceRecord('ne_10m_land.geojson.gz');
  const coastRecord = sourceRecord('ne_10m_coastline.geojson.gz');
  const gridRecord = sourceRecord('bathymetry-grid.json.gz');
  const [land, coastline, bathymetry] = await Promise.all([
    readVerifiedGeoJson(landFile, landRecord.sha256),
    readVerifiedGeoJson(coastlineFile, coastRecord.sha256),
    readVerifiedBathymetry(gridFile, gridRecord.sha256),
  ]);
  const geometry = buildAtlasGeometry({
    land,
    coastline,
    bathymetry,
    config: atlasMapConfig,
    provenance: {
      stride: manifest.bathymetry.stride,
      sourceHashes: { land: landRecord.sha256, coastline: coastRecord.sha256, bathymetry: gridRecord.sha256 },
    },
  });
  return `${JSON.stringify(geometry)}\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const expected = await generate();
  if (process.argv.includes('--check')) {
    const current = await readFile(outputPath, 'utf8').catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (current !== expected) {
      console.error('Atlas geometry differs from deterministic generated output. Run npm run atlas:build.');
      process.exitCode = 1;
    } else console.log(`Atlas geometry is deterministic (${Buffer.byteLength(expected)} bytes).`);
  } else {
    await (await import('node:fs/promises')).mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, expected);
    console.log(`Wrote ${outputPath} (${Buffer.byteLength(expected)} bytes, sha256 ${sha256(expected)}).`);
  }
}
