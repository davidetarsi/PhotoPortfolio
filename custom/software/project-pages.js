import { validateProjectMeta } from './project-schema.js';
import { personalTexts } from '../texts.it.js';

const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function unavailableError(message, cause) {
  const error = new SoftwarePageDataError(message, null, cause);
  return error;
}

export class SoftwarePageDataError extends Error {
  constructor(message, status = null, cause = undefined) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'SoftwarePageDataError';
    this.status = status;
  }
}

async function readJson(fetchImpl, url, message, { htmlFallbackAsNotFound = false } = {}) {
  let response;
  try {
    response = await fetchImpl(url);
  } catch (error) {
    throw unavailableError(message, error);
  }
  if (!response?.ok) {
    throw new SoftwarePageDataError(message, Number.isInteger(response?.status) ? response.status : null);
  }
  const contentType = response.headers?.get?.('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (htmlFallbackAsNotFound && contentType === 'text/html') {
    throw new SoftwarePageDataError(message, 404);
  }
  try {
    return await response.json();
  } catch (error) {
    throw unavailableError(message, error);
  }
}

export async function fetchProjectIndex(fetchImpl = globalThis.fetch) {
  const projects = await readJson(
    fetchImpl,
    '/generated/software/projects-index.json',
    'Software index unavailable',
  );
  if (!Array.isArray(projects)) throw unavailableError('Software index unavailable');

  try {
    const seenSlugs = new Set();
    return projects.map(project => {
      const sourceFile = `${typeof project?.slug === 'string' ? project.slug : 'unknown'}.md`;
      const validated = validateProjectMeta(project, sourceFile);
      if (seenSlugs.has(validated.slug)) throw new Error(`${sourceFile}: slug is duplicated in the index`);
      seenSlugs.add(validated.slug);
      return validated;
    });
  } catch (error) {
    throw unavailableError('Software index unavailable', error);
  }
}

export async function fetchProjectDetail(slug, fetchImpl = globalThis.fetch) {
  if (typeof slug !== 'string' || !SAFE_SLUG.test(slug)) {
    const error = unavailableError('Software project unavailable');
    error.code = 'INVALID_SLUG';
    throw error;
  }

  const project = await readJson(
    fetchImpl,
    `/generated/software/projects/${encodeURIComponent(slug)}.json`,
    'Software project unavailable',
    { htmlFallbackAsNotFound: true },
  );
  try {
    if (!project || typeof project !== 'object' || Array.isArray(project)) {
      throw new Error('detail must be an object');
    }

    const { bodyHtml, ...rawMeta } = project;
    if (typeof bodyHtml !== 'string' || !bodyHtml.trim()) {
      throw new Error('bodyHtml must be a non-empty sanitized string');
    }
    const validated = validateProjectMeta(rawMeta, `${slug}.md`);
    if (validated.slug !== slug) throw new Error('detail slug does not match the requested slug');
    return { ...validated, bodyHtml };
  } catch (error) {
    throw unavailableError('Software project unavailable', error);
  }
}

export function primaryProjectAction(project) {
  if (typeof project?.productUrl === 'string' && project.productUrl) {
    return { href: project.productUrl, label: personalTexts.software.actions.product };
  }
  if (typeof project?.storeUrl === 'string' && project.storeUrl) {
    return { href: project.storeUrl, label: personalTexts.software.actions.store };
  }
  if (typeof project?.caseStudyUrl === 'string' && project.caseStudyUrl) {
    return { href: project.caseStudyUrl, label: personalTexts.software.actions.caseStudy };
  }
  return null;
}
