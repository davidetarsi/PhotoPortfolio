import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { compileMarkdown, toProjectIndex } from './project-content.js';
import { validateProjectMeta } from './project-schema.js';

const MANIFEST_FILE = 'preview.json';
const MANIFEST_FIELDS = new Set(['title', 'slug', 'summary', 'technologies', 'repositoryUrl', 'coverFile']);
const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function insideDirectory(root, candidate) {
  const relative = path.relative(root, candidate);
  return (
    relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

async function resolveDraftFile(root, relativePath, slug, label) {
  const candidate = path.resolve(root, relativePath);
  let resolved;
  try {
    resolved = await realpath(candidate);
  } catch (error) {
    throw new Error(`${slug}: ${label} ${relativePath} could not be resolved: ${error.message}`, {
      cause: error,
    });
  }
  if (!insideDirectory(root, resolved)) {
    throw new Error(`${slug}: ${label} ${relativePath} must resolve inside the draft directory`);
  }

  let info;
  try {
    info = await stat(resolved);
  } catch (error) {
    throw new Error(`${slug}: ${label} ${relativePath} could not be inspected: ${error.message}`, {
      cause: error,
    });
  }
  if (!info.isFile()) throw new Error(`${slug}: ${label} ${relativePath} must be a regular file`);
  return resolved;
}

function validateManifestEntry(entry, index, seenSlugs) {
  const source = `${MANIFEST_FILE}[${index}]`;
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new Error(`${source}: entry must be an object`);
  }

  for (const field of Object.keys(entry)) {
    if (!MANIFEST_FIELDS.has(field)) throw new Error(`${source}: ${field} is not a recognized field`);
  }
  for (const field of MANIFEST_FIELDS) {
    if (!Object.hasOwn(entry, field)) throw new Error(`${source}: ${field} is required`);
  }

  if (typeof entry.slug !== 'string' || !SAFE_SLUG.test(entry.slug)) {
    throw new Error(`${source}: slug must contain lowercase letters, digits, and single dashes`);
  }
  if (seenSlugs.has(entry.slug)) throw new Error(`${entry.slug}: ${source} contains a duplicate slug`);
  seenSlugs.add(entry.slug);

  if (
    typeof entry.coverFile !== 'string' ||
    !entry.coverFile ||
    entry.coverFile !== path.basename(entry.coverFile) ||
    entry.coverFile.includes('..') ||
    entry.coverFile.includes('%') ||
    entry.coverFile.includes('\\') ||
    entry.coverFile.includes('\0') ||
    entry.coverFile.includes('?') ||
    entry.coverFile.includes('#') ||
    path.extname(entry.coverFile).toLowerCase() !== '.svg'
  ) {
    throw new Error(`${entry.slug}: ${source} coverFile must be a safe .svg basename`);
  }

  // Validate the complete metadata contract before reading any project files.
  const { coverFile, ...metadata } = entry;
  const project = validateProjectMeta(
    {
      ...metadata,
      status: 'active',
      featured: false,
      order: index,
      cover: `/projects/${entry.slug}/${coverFile}`,
    },
    `${entry.slug}.md`,
  );
  return { ...project, sourceFile: `${entry.slug}.md`, coverFile };
}

/**
 * Load an isolated, read-only catalog from docs/drafts for local preview.
 * No content or asset is written to public/ or the normal M5 output.
 *
 * @param {{ draftDir: string }} options
 * @returns {Promise<{ projects: Array<object>, resources: Map<string, {contentType: string, body: Buffer|string}> }>}
 */
export async function loadDraftPreview({ draftDir }) {
  if (typeof draftDir !== 'string' || !draftDir.trim()) {
    throw new TypeError('draftDir must be a non-empty path');
  }

  let root;
  try {
    root = await realpath(draftDir);
  } catch (error) {
    throw new Error(`Draft directory ${draftDir} could not be resolved: ${error.message}`, { cause: error });
  }
  const rootInfo = await stat(root);
  if (!rootInfo.isDirectory()) throw new Error(`Draft directory ${draftDir} must be a directory`);

  const manifestPath = await resolveDraftFile(root, MANIFEST_FILE, 'preview', 'manifest');
  let entries;
  try {
    entries = JSON.parse(await readFile(manifestPath, 'utf8'));
  } catch (error) {
    throw new Error(`${MANIFEST_FILE}: manifest must contain valid JSON: ${error.message}`, { cause: error });
  }
  if (!Array.isArray(entries)) throw new Error(`${MANIFEST_FILE}: manifest must be an array`);

  const seenSlugs = new Set();
  const validated = entries.map((entry, index) => validateManifestEntry(entry, index, seenSlugs));
  const projects = [];
  const resources = new Map();

  for (const draft of validated) {
    const markdownPath = await resolveDraftFile(root, draft.sourceFile, draft.slug, 'Markdown source');
    const coverPath = await resolveDraftFile(root, draft.coverFile, draft.slug, 'cover');
    let markdown;
    let cover;
    try {
      [markdown, cover] = await Promise.all([readFile(markdownPath, 'utf8'), readFile(coverPath)]);
    } catch (error) {
      throw new Error(
        `${draft.slug}: could not read ${draft.sourceFile} or ${draft.coverFile}: ${error.message}`,
        { cause: error },
      );
    }
    if (!markdown.trim())
      throw new Error(`${draft.slug}: ${draft.sourceFile} must contain non-empty Markdown`);

    const { sourceFile, coverFile, ...metadata } = draft;
    const project = { ...metadata, bodyHtml: compileMarkdown(markdown) };
    projects.push(project);
    resources.set(project.cover, { contentType: 'image/svg+xml', body: cover });
    resources.set(`/generated/software/projects/${project.slug}.json`, {
      contentType: 'application/json',
      body: JSON.stringify(project),
    });
  }

  resources.set('/generated/software/projects-index.json', {
    contentType: 'application/json',
    body: JSON.stringify(toProjectIndex(projects)),
  });

  return { projects, resources };
}
