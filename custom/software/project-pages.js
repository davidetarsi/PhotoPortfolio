const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function unavailableError(message, cause) {
  return new Error(message, cause === undefined ? undefined : { cause });
}

async function readJson(fetchImpl, url, message) {
  try {
    const response = await fetchImpl(url);
    if (!response?.ok) throw new Error(`HTTP ${response?.status ?? 'error'}`);
    return await response.json();
  } catch (error) {
    throw unavailableError(message, error);
  }
}

export async function fetchProjectIndex(fetchImpl = globalThis.fetch) {
  const projects = await readJson(fetchImpl, '/generated/software/projects-index.json', 'Software index unavailable');
  if (!Array.isArray(projects)) throw unavailableError('Software index unavailable');
  return projects;
}

export async function fetchProjectDetail(slug, fetchImpl = globalThis.fetch) {
  if (typeof slug !== 'string' || !SAFE_SLUG.test(slug)) {
    throw unavailableError('Software project unavailable');
  }

  const project = await readJson(
    fetchImpl,
    `/generated/software/projects/${encodeURIComponent(slug)}.json`,
    'Software project unavailable',
  );
  if (!project || typeof project !== 'object' || Array.isArray(project) || project.slug !== slug) {
    throw unavailableError('Software project unavailable');
  }
  return project;
}

export function primaryProjectAction(project) {
  if (typeof project?.productUrl === 'string' && project.productUrl) {
    return { href: project.productUrl, label: 'Apri il progetto' };
  }
  if (typeof project?.storeUrl === 'string' && project.storeUrl) {
    return { href: project.storeUrl, label: 'Vai allo store' };
  }
  if (typeof project?.caseStudyUrl === 'string' && project.caseStudyUrl) {
    return { href: project.caseStudyUrl, label: 'Leggi il case study' };
  }
  return null;
}
