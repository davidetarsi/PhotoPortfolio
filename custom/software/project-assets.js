import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { JSDOM } from 'jsdom';

function isWithinDirectory(directory, candidate) {
  const relative = path.relative(directory, candidate);
  return (
    relative === '' ||
    (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))
  );
}

function resolveSiteAssetPath(slug, assetPath) {
  if (typeof assetPath !== 'string' || !assetPath.startsWith('/') || assetPath.startsWith('//')) {
    throw new Error(`${slug}: unsafe asset path ${JSON.stringify(assetPath)}`);
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(assetPath);
  } catch {
    throw new Error(`${slug}: unsafe asset path ${JSON.stringify(assetPath)} (invalid URL encoding)`);
  }

  const segments = decodedPath.slice(1).split('/');
  if (
    !decodedPath.startsWith('/') ||
    decodedPath.startsWith('//') ||
    decodedPath.includes('\\') ||
    decodedPath.includes('\0') ||
    decodedPath.includes('?') ||
    decodedPath.includes('#') ||
    segments.some(segment => !segment || segment === '.' || segment === '..')
  ) {
    throw new Error(`${slug}: unsafe asset path ${JSON.stringify(assetPath)}`);
  }

  return path.join(...segments);
}

async function assertAsset(project, assetPath, publicRoot) {
  const relativePath = resolveSiteAssetPath(project.slug, assetPath);
  const resolvedPath = path.resolve(publicRoot, relativePath);
  if (!isWithinDirectory(publicRoot, resolvedPath)) {
    throw new Error(`${project.slug}: asset path escapes public: ${assetPath}`);
  }

  let resolvedRealPath;
  try {
    resolvedRealPath = await realpath(resolvedPath);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      throw new Error(`${project.slug}: asset file does not exist: ${assetPath}`, { cause: error });
    }
    throw error;
  }

  if (!isWithinDirectory(publicRoot, resolvedRealPath)) {
    throw new Error(`${project.slug}: asset resolves outside public: ${assetPath}`);
  }

  const assetStat = await stat(resolvedRealPath);
  if (!assetStat.isFile()) {
    throw new Error(`${project.slug}: asset is not a regular file: ${assetPath}`);
  }
}

/**
 * Verify every local project image before writing generated project artifacts.
 * `cover` and sanitized Markdown image URLs are site-relative paths under public.
 */
export async function assertProjectAssets(projects, publicDir = 'public') {
  if (!Array.isArray(projects)) throw new TypeError('projects must be an array');
  const publicRoot = await realpath(path.resolve(publicDir));

  for (const project of projects) {
    if (!project || typeof project.slug !== 'string') {
      throw new TypeError('each project must have a string slug');
    }
    if (typeof project.bodyHtml !== 'string') {
      throw new TypeError(`${project.slug}: bodyHtml must be a string`);
    }

    await assertAsset(project, project.cover, publicRoot);
    const document = new JSDOM(project.bodyHtml).window.document;
    const imagePaths = [...document.querySelectorAll('img[src]')].map(image => image.getAttribute('src'));
    for (const imagePath of imagePaths) await assertAsset(project, imagePath, publicRoot);
  }
}
