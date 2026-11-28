const REQUIRED_FIELDS = ['title', 'slug', 'summary', 'status', 'featured', 'order', 'cover', 'technologies'];

const OPTIONAL_FIELDS = [
  'productUrl',
  'repositoryUrl',
  'storeUrl',
  'caseStudyUrl',
  'startedAt',
  'completedAt',
  'role',
];

const RESERVED_SLUGS = new Set([
  'software',
  'fotografia',
  'about',
  'admin',
  'album',
  'api',
  'assets',
  'index',
]);

const STATUSES = new Set(['active', 'completed', 'archived']);
const COVER_EXTENSIONS = new Set(['.webp', '.png', '.jpg', '.jpeg', '.svg']);
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function invalid(sourceFile, field, reason) {
  throw new Error(`${sourceFile}: ${field} ${reason}`);
}

function isIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function validateHttpsUrl(value, sourceFile, field) {
  if (typeof value !== 'string' || !value.trim()) invalid(sourceFile, field, 'must be a non-empty HTTPS URL');

  let url;
  try {
    url = new URL(value);
  } catch {
    invalid(sourceFile, field, 'must be a valid HTTPS URL');
  }

  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) {
    invalid(sourceFile, field, 'must use HTTPS without credentials');
  }

  return url;
}

function validateRepositoryUrl(value, sourceFile) {
  const url = validateHttpsUrl(value, sourceFile, 'repositoryUrl');
  const canonicalPath = value.match(/^https:\/\/github\.com\/([^/?#%]+)\/([^/?#%]+)$/i);
  const owner = canonicalPath?.[1];
  const repository = canonicalPath?.[2];
  const validOwner =
    typeof owner === 'string' && owner.length <= 39 && /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(owner);
  const validRepository =
    typeof repository === 'string' &&
    repository.length <= 100 &&
    repository !== '.' &&
    repository !== '..' &&
    /^[A-Za-z0-9._-]+$/.test(repository);

  if (
    url.hostname.toLowerCase() !== 'github.com' ||
    url.search ||
    url.hash ||
    !validOwner ||
    !validRepository
  ) {
    invalid(
      sourceFile,
      'repositoryUrl',
      'must be a canonical https://github.com/<owner>/<repo> URL with valid GitHub names',
    );
  }
}

function validateCover(value, slug, sourceFile) {
  if (typeof value !== 'string') invalid(sourceFile, 'cover', 'must be a site-relative project image path');
  const prefix = `/projects/${slug}/`;
  const filename = value.startsWith(prefix) ? value.slice(prefix.length) : '';
  const extension = filename.slice(filename.lastIndexOf('.')).toLowerCase();

  if (
    !filename ||
    filename.includes('/') ||
    filename.includes('\\') ||
    value.includes('..') ||
    filename.split('/').some(part => part === '.' || part === '..') ||
    value.includes('?') ||
    value.includes('#') ||
    !COVER_EXTENSIONS.has(extension) ||
    filename.startsWith('.')
  ) {
    invalid(sourceFile, 'cover', `must be /projects/${slug}/<filename> with a supported image extension`);
  }
}

export function validateProjectMeta(raw, sourceFile) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    invalid(sourceFile, 'front matter', 'must be an object');

  const allowedFields = new Set([...REQUIRED_FIELDS, ...OPTIONAL_FIELDS]);
  for (const field of Object.keys(raw)) {
    if (!allowedFields.has(field)) invalid(sourceFile, field, 'is not a recognized field');
  }
  for (const field of REQUIRED_FIELDS) {
    if (!Object.hasOwn(raw, field)) invalid(sourceFile, field, 'is required');
  }

  for (const field of ['title', 'summary']) {
    if (typeof raw[field] !== 'string' || !raw[field].trim())
      invalid(sourceFile, field, 'must be a non-empty string');
  }

  if (typeof raw.slug !== 'string' || !SLUG_PATTERN.test(raw.slug)) {
    invalid(sourceFile, 'slug', 'must contain lowercase letters, digits, and single dashes');
  }
  if (RESERVED_SLUGS.has(raw.slug)) invalid(sourceFile, 'slug', 'is reserved by a site or template route');
  const expectedSlug = String(sourceFile).split(/[\\/]/).at(-1).replace(/\.md$/i, '');
  if (raw.slug !== expectedSlug) invalid(sourceFile, 'slug', `must match filename slug "${expectedSlug}"`);

  if (!STATUSES.has(raw.status)) invalid(sourceFile, 'status', 'must be active, completed, or archived');
  if (typeof raw.featured !== 'boolean') invalid(sourceFile, 'featured', 'must be a boolean');
  if (!Number.isInteger(raw.order) || raw.order < 0)
    invalid(sourceFile, 'order', 'must be a nonnegative integer');
  validateCover(raw.cover, raw.slug, sourceFile);

  if (!Array.isArray(raw.technologies) || raw.technologies.length === 0) {
    invalid(sourceFile, 'technologies', 'must be a non-empty list of strings');
  }
  if (raw.technologies.some(technology => typeof technology !== 'string' || !technology.trim())) {
    invalid(sourceFile, 'technologies', 'must contain only non-empty strings');
  }

  for (const field of ['productUrl', 'storeUrl', 'caseStudyUrl']) {
    if (Object.hasOwn(raw, field)) validateHttpsUrl(raw[field], sourceFile, field);
  }
  if (Object.hasOwn(raw, 'repositoryUrl')) validateRepositoryUrl(raw.repositoryUrl, sourceFile);
  for (const field of ['startedAt', 'completedAt']) {
    if (Object.hasOwn(raw, field) && !isIsoDate(raw[field]))
      invalid(sourceFile, field, 'must be a valid ISO date (YYYY-MM-DD)');
  }
  if (Object.hasOwn(raw, 'role') && (typeof raw.role !== 'string' || !raw.role.trim())) {
    invalid(sourceFile, 'role', 'must be a non-empty string');
  }

  return {
    ...raw,
    title: raw.title.trim(),
    summary: raw.summary.trim(),
    technologies: [...raw.technologies].map(technology => technology.trim()),
  };
}
