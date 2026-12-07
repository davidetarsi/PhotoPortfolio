import { createHash } from 'node:crypto';
import { access, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { parseBathymetryCsv, validateBathymetryGrid } from './bathymetry-source.js';
import { MAX_DECOMPRESSED_BYTES } from './source-provenance.js';
import { atlasMapConfig } from '../../custom/data/atlas-map.config.js';

const [WEST, SOUTH, EAST, NORTH] = atlasMapConfig.bounds;

const NATURAL_EARTH_REVISION = '9380cca83db5f9aef52d5e762765100745f84b27';
const NATURAL_EARTH_LICENSE = 'https://www.naturalearthdata.com/about/terms-of-use/';
const EMODNET_TERMS =
  'https://emodnet.ec.europa.eu/en/terms-use-emodnet-online-services-data-and-data-products';
const EMODNET_DATASET = 'https://erddap.emodnet.eu/erddap/griddap/bathymetry_dtm_2024';
const MAX_COMPRESSED_BYTES = 50 * 1024 * 1024;

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function readResponseBounded(response) {
  const chunks = [];
  let total = 0;
  if (response.body) {
    for await (const chunk of response.body) {
      const bytes = Buffer.from(chunk);
      total += bytes.length;
      if (total > MAX_COMPRESSED_BYTES)
        throw new Error(`download exceeds ${MAX_COMPRESSED_BYTES} byte transfer limit`);
      chunks.push(bytes);
    }
  } else {
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_COMPRESSED_BYTES)
      throw new Error(`download exceeds ${MAX_COMPRESSED_BYTES} byte transfer limit`);
    chunks.push(bytes);
    total = bytes.length;
  }
  return Buffer.concat(chunks, total);
}

function boundedGunzip(bytes) {
  const output = gunzipSync(bytes, { maxOutputLength: MAX_DECOMPRESSED_BYTES });
  if (output.length > MAX_DECOMPRESSED_BYTES) throw new Error('decompressed input exceeds 50 MiB');
  return output;
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function validateGeoJsonBytes(bytes) {
  let document;
  try {
    document = JSON.parse(bytes.toString('utf8'));
  } catch (error) {
    throw new Error('Natural Earth response is not valid JSON', { cause: error });
  }
  if (document?.type !== 'FeatureCollection' || !Array.isArray(document.features))
    throw new Error('Natural Earth response is not a FeatureCollection');
  const visitCoordinates = value => {
    if (Array.isArray(value) && value.length >= 2 && typeof value[0] === 'number') {
      if (!value.every(Number.isFinite)) throw new Error('Natural Earth contains non-finite coordinates');
      return;
    }
    if (!Array.isArray(value)) throw new Error('Natural Earth geometry has invalid coordinates');
    value.forEach(visitCoordinates);
  };
  for (const feature of document.features) {
    if (!feature || feature.type !== 'Feature' || !feature.geometry || !('coordinates' in feature.geometry))
      throw new Error('Natural Earth contains an invalid feature');
    visitCoordinates(feature.geometry.coordinates);
  }
  return document;
}

function attributeValue(rows, variable, name) {
  const row = rows.find(entry => entry[0] === 'attribute' && entry[1] === variable && entry[2] === name);
  return row?.[4];
}

function parseRange(value, axisName) {
  const range = String(value ?? '')
    .split(',')
    .map(part => Number(part.trim()));
  if (range.length !== 2 || !range.every(Number.isFinite) || range[0] >= range[1]) {
    throw new Error(`EMODnet ${axisName} actual_range is invalid`);
  }
  return range;
}

export function inspectEmodnetMetadata(metadata) {
  const rows = metadata?.table?.rows;
  if (!Array.isArray(rows)) throw new Error('EMODnet metadata has no attribute table');
  const variables = rows.filter(row => row[0] === 'variable' && row[1] === 'elevation');
  if (
    variables.length !== 1 ||
    String(variables[0][4])
      .split(',')
      .map(axis => axis.trim())
      .join(',') !== 'latitude,longitude'
  ) {
    throw new Error('EMODnet elevation dimensions must be latitude, longitude in this order');
  }

  const axes = {};
  for (const [name, expectedUnits, expectedAxis, expectedLongName, coverage] of [
    ['latitude', 'degrees_north', 'Y', 'latitude', [42, 45]],
    ['longitude', 'degrees_east', 'X', 'longitude', [11.5, 16]],
  ]) {
    const attrs = {
      units: attributeValue(rows, name, 'units'),
      axis: attributeValue(rows, name, 'axis'),
      longName: attributeValue(rows, name, 'long_name'),
      actualRange: parseRange(attributeValue(rows, name, 'actual_range'), name),
      resolution: Number(
        attributeValue(rows, 'NC_GLOBAL', `geospatial_${name === 'latitude' ? 'lat' : 'lon'}_resolution`),
      ),
    };
    const dimension = rows.find(row => row[0] === 'dimension' && row[1] === name);
    const dimensionSpacing = dimension?.[4]?.match(/averageSpacing=([\d.eE+-]+)/)?.[1];
    if (
      attrs.units !== expectedUnits ||
      attrs.axis !== expectedAxis ||
      String(attrs.longName).toLowerCase() !== expectedLongName ||
      !Number.isFinite(attrs.resolution) ||
      attrs.resolution <= 0 ||
      !dimension ||
      !String(dimension[4]).includes('evenlySpaced=true') ||
      !dimensionSpacing ||
      Math.abs(Number(dimensionSpacing) - attrs.resolution) > 1e-10 ||
      attrs.actualRange[0] > coverage[0] ||
      attrs.actualRange[1] < coverage[1]
    ) {
      throw new Error(
        `EMODnet ${name} axis metadata does not match expected units, extent and regular resolution`,
      );
    }
    axes[name] = attrs;
  }

  const elevationUnits = attributeValue(rows, 'elevation', 'units');
  const elevationName = attributeValue(rows, 'elevation', 'long_name');
  const elevationComment = attributeValue(rows, 'elevation', 'comment');
  if (
    elevationUnits !== 'm' ||
    !/lowest astronomical tide/i.test(String(elevationName)) ||
    !/negative values/i.test(String(elevationComment))
  ) {
    throw new Error('EMODnet elevation metadata does not confirm metres, negative depth sign and LAT datum');
  }
  return { dimensionOrder: ['latitude', 'longitude'], axes, elevationUnits, datum: 'LAT' };
}

export async function downloadFilesAtomically({
  targetDirectory: requestedDirectory,
  files,
  fetchImpl = fetch,
  replace = false,
  prepare,
}) {
  // Without a trailing slash: the stage and the backup are siblings named after it, not children.
  const targetDirectory = resolve(requestedDirectory);
  if (!Array.isArray(files) || files.length === 0)
    throw new TypeError('files must contain at least one source');
  for (const file of files) {
    if (
      !file ||
      typeof file.url !== 'string' ||
      typeof file.fileName !== 'string' ||
      basename(file.fileName) !== file.fileName ||
      file.fileName === '.' ||
      file.fileName === '..'
    ) {
      throw new TypeError('each source requires a URL and a safe fileName');
    }
  }
  const targetExists = await exists(targetDirectory);
  if (targetExists && !replace)
    throw new Error(`source directory already exists: ${targetDirectory} (use --replace to replace it)`);

  const parent = dirname(targetDirectory);
  await mkdir(parent, { recursive: true });
  const stageDirectory = await mkdtemp(join(parent, `.${basename(targetDirectory)}.stage-`));
  let backupDirectory;
  let installed = false;
  try {
    const records = [];
    const rawByName = new Map();
    const queue = [...files];
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const source = queue[cursor];
      const response = await fetchImpl(source.url, { signal: AbortSignal.timeout(120_000) });
      if (!response.ok) throw new Error(`download failed with HTTP ${response.status}: ${source.url}`);
      const transferBytes = await readResponseBounded(response);
      const bytes = source.downloadIsGzip ? boundedGunzip(transferBytes) : transferBytes;
      if (bytes.length > MAX_DECOMPRESSED_BYTES)
        throw new Error(`decompressed input exceeds ${MAX_DECOMPRESSED_BYTES} byte limit: ${source.url}`);
      await source.validate?.(bytes);
      const output = source.gzip ? gzipSync(bytes, { level: 9 }) : bytes;
      await writeFile(join(stageDirectory, source.fileName), output, { flag: 'wx' });
      rawByName.set(source.fileName, bytes);
      records.push({
        fileName: source.fileName,
        url: source.url,
        sha256: sha256(bytes),
        bytes: bytes.length,
        ...(source.dataset ? { dataset: source.dataset } : {}),
        ...(source.version ? { version: source.version } : {}),
        ...(source.revision ? { revision: source.revision } : {}),
        ...(source.licenseUrl ? { licenseUrl: source.licenseUrl } : {}),
        ...(source.attribution ? { attribution: source.attribution } : {}),
      });
      const nextFiles = await source.after?.({ bytes, records, rawByName });
      if (nextFiles) queue.push(...nextFiles);
    }
    await prepare?.({ stageDirectory, records, rawByName });

    if (targetExists) {
      backupDirectory = `${targetDirectory}.backup-${process.pid}-${Date.now()}`;
      await rename(targetDirectory, backupDirectory);
    }
    try {
      await rename(stageDirectory, targetDirectory);
      installed = true;
    } catch (error) {
      if (backupDirectory) await rename(backupDirectory, targetDirectory);
      backupDirectory = undefined;
      throw error;
    }
    if (backupDirectory) {
      await rm(backupDirectory, { recursive: true, force: true });
      backupDirectory = undefined;
    }
    return records;
  } finally {
    if (!installed) await rm(stageDirectory, { recursive: true, force: true });
    if (backupDirectory && !(await exists(targetDirectory))) await rename(backupDirectory, targetDirectory);
  }
}

function makeBathymetryQuery(stride, sourceMetadata) {
  const bounds = { latitude: [SOUTH, NORTH], longitude: [WEST, EAST] };
  const steps = {};
  const constraints = sourceMetadata.dimensionOrder.map(axisName => {
    const axis = sourceMetadata.axes[axisName];
    const [low, high] = bounds[axisName];
    const step = axis.resolution * stride;
    if (low - step < axis.actualRange[0] || high + step > axis.actualRange[1])
      throw new Error(`EMODnet ${axisName} range does not provide the required one-step halo`);
    steps[axisName] = step;
    return `[(${(low - step).toFixed(10)}):${stride}:(${(high + step).toFixed(10)})]`;
  });
  const url = new URL(`${EMODNET_DATASET}.csv`);
  url.search = `elevation${constraints.join('')}`;
  return { url: url.toString(), steps };
}

function chooseStride(sourceMetadata) {
  let stride = 8;
  while (true) {
    const counts = sourceMetadata.dimensionOrder.map(axisName => {
      const [low, high] = axisName === 'latitude' ? [SOUTH, NORTH] : [WEST, EAST];
      const step = sourceMetadata.axes[axisName].resolution * stride;
      return Math.ceil((high - low + 2 * step) / step) + 1;
    });
    if (counts[0] * counts[1] <= 250_000) return stride;
    stride += 1;
  }
}

export async function acquireAtlasSources({
  directory = new URL('./data/', import.meta.url).pathname,
  fetchImpl = fetch,
  replace = false,
  now = () => new Date(),
} = {}) {
  const revision = NATURAL_EARTH_REVISION;
  const naturalEarthBase = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${revision}/geojson`;
  let stride;
  let bathymetry;
  let metadata;
  let sourceMetadata;
  let csvGrid;
  let queryRecord;
  const records = await downloadFilesAtomically({
    targetDirectory: directory,
    fetchImpl,
    replace,
    files: [
      {
        fileName: 'ne_10m_land.geojson.gz',
        url: `${naturalEarthBase}/ne_10m_land.geojson`,
        gzip: true,
        dataset: 'Natural Earth 1:10m Land',
        version: '5.1.1',
        revision,
        licenseUrl: NATURAL_EARTH_LICENSE,
        attribution: 'Made with Natural Earth.',
        validate: validateGeoJsonBytes,
      },
      {
        fileName: 'ne_10m_coastline.geojson.gz',
        url: `${naturalEarthBase}/ne_10m_coastline.geojson`,
        gzip: true,
        dataset: 'Natural Earth 1:10m Coastline',
        version: '4.1.0',
        revision,
        licenseUrl: NATURAL_EARTH_LICENSE,
        attribution: 'Made with Natural Earth.',
        validate: validateGeoJsonBytes,
      },
      {
        fileName: 'emodnet-metadata.json',
        url: 'https://erddap.emodnet.eu/erddap/info/bathymetry_dtm_2024/index.json',
        dataset: 'EMODnet Digital Bathymetry DTM 2024 metadata',
        version: 'DTM 2024',
        licenseUrl: EMODNET_TERMS,
        attribution:
          'This data product was created by EMODnet and is owned by the EU and licensed under CC BY 4.0.',
        validate(bytes) {
          try {
            metadata = JSON.parse(bytes.toString('utf8'));
          } catch (error) {
            throw new Error('EMODnet metadata is not valid JSON', { cause: error });
          }
          sourceMetadata = inspectEmodnetMetadata(metadata);
        },
        after() {
          stride = chooseStride(sourceMetadata);
          bathymetry = makeBathymetryQuery(stride, sourceMetadata);
          return [
            {
              fileName: 'emodnet-dtm-2024.csv.gz',
              url: bathymetry.url,
              gzip: true,
              dataset: 'EMODnet Digital Bathymetry DTM 2024, elevation',
              version: 'DTM 2024',
              licenseUrl: EMODNET_TERMS,
              attribution:
                'This data product was created by EMODnet and is owned by the EU and licensed under CC BY 4.0.',
              validate(bytes) {
                const csv = bytes.toString('utf8');
                csvGrid = parseBathymetryCsv(csv, {
                  datum: sourceMetadata.datum,
                  units: sourceMetadata.elevationUnits,
                });
                const latitudeStep = Math.abs(csvGrid.latitudes[0] - csvGrid.latitudes[1]);
                const longitudeStep = csvGrid.longitudes[1] - csvGrid.longitudes[0];
                if (
                  Math.abs(latitudeStep - bathymetry.steps.latitude) > 1e-7 ||
                  Math.abs(longitudeStep - bathymetry.steps.longitude) > 1e-7
                ) {
                  throw new Error(
                    'ERDDAP CSV axis spacing does not match metadata resolution and requested stride',
                  );
                }
                queryRecord = {
                  url: bathymetry.url,
                  stride,
                  resolutionDegrees: { latitude: latitudeStep, longitude: longitudeStep },
                };
              },
            },
          ];
        },
      },
    ],
    async prepare({ stageDirectory, records: downloadedRecords, rawByName }) {
      const metadataBytes = rawByName.get('emodnet-metadata.json');
      const metadataHash = sha256(metadataBytes);
      const csvRecord = downloadedRecords.find(record => record.fileName === 'emodnet-dtm-2024.csv.gz');
      const normalizedBytes = Buffer.from(`${JSON.stringify(csvGrid)}\n`);
      const normalizedName = 'bathymetry-grid.json.gz';
      await writeFile(join(stageDirectory, normalizedName), gzipSync(normalizedBytes, { level: 9 }), {
        flag: 'wx',
      });
      const meanLatitude = (csvGrid.latitudes[0] + csvGrid.latitudes.at(-1)) / 2;
      const degreeMeters = (Math.PI * 6371008.8) / 180;
      const normalizedRecord = {
        fileName: normalizedName,
        dataset: 'EMODnet Digital Bathymetry DTM 2024, normalized grid',
        version: 'DTM 2024',
        url: queryRecord.url,
        sha256: sha256(normalizedBytes),
        bytes: normalizedBytes.length,
        csvSha256: csvRecord.sha256,
        metadataSha256: metadataHash,
        licenseUrl: EMODNET_TERMS,
        attribution:
          'This data product was created by EMODnet and is owned by the EU and licensed under CC BY 4.0.',
        stride,
        sourceResolutionDegrees: {
          latitude: sourceMetadata.axes.latitude.resolution,
          longitude: sourceMetadata.axes.longitude.resolution,
        },
        effectiveResolution: {
          latitudeDegrees: queryRecord.resolutionDegrees.latitude,
          longitudeDegrees: queryRecord.resolutionDegrees.longitude,
          approximateMetersAtMeanLatitude: {
            northSouth: Math.round(degreeMeters * queryRecord.resolutionDegrees.latitude),
            eastWest: Math.round(
              degreeMeters *
                Math.cos((meanLatitude * Math.PI) / 180) *
                queryRecord.resolutionDegrees.longitude,
            ),
            meanLatitudeDegrees: Number(meanLatitude.toFixed(8)),
          },
        },
        datum: 'LAT',
        units: 'm',
        columns: csvGrid.columns,
        rows: csvGrid.rows,
        sampleCount: csvGrid.elevation.length,
      };
      const normalizedGrid = JSON.parse(normalizedBytes.toString('utf8'));
      validateBathymetryGrid(normalizedGrid);
      const provenance = {
        schemaVersion: 1,
        acquiredAt: now().toISOString(),
        files: [...downloadedRecords, normalizedRecord],
        bathymetry: normalizedRecord,
        notes: [
          'EMODnet elevation is relative to Lowest Astronomical Tide (LAT); negative values indicate below-datum bathymetry.',
          'EMODnet DTM is a model and must not be used for navigation or safety at sea.',
          'Stride sampling is a declared decimation; effective spacing is not the native 1/16 arc-minute resolution.',
        ],
      };
      await writeFile(join(stageDirectory, 'source.json'), `${JSON.stringify(provenance, null, 2)}\n`, {
        flag: 'wx',
      });
    },
  });
  return records;
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const replace = process.argv.includes('--replace');
  const unknownFlags = process.argv.slice(2).filter(arg => arg !== '--replace');
  if (unknownFlags.length) throw new Error(`unknown arguments: ${unknownFlags.join(', ')}`);
  const outputDirectory = new URL('./data/', import.meta.url).pathname;
  const result = await acquireAtlasSources({ directory: outputDirectory, replace });
  const stats = await Promise.all(
    result.map(async record => ({ file: record.fileName, bytes: record.bytes, sha256: record.sha256 })),
  );
  process.stdout.write(`${JSON.stringify({ outputDirectory, files: stats }, null, 2)}\n`);
}
