import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import { load as loadYaml } from 'js-yaml';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import { validateProjectMeta } from './project-schema.js';

const ALLOWED_TAGS = [
  'h2',
  'h3',
  'h4',
  'p',
  'ul',
  'ol',
  'li',
  'strong',
  'em',
  'blockquote',
  'code',
  'pre',
  'a',
  'img',
];

const rejectExecutableFrontMatter = () => {
  throw new TypeError('JavaScript front matter is not supported');
};

const frontMatterOptions = {
  engines: {
    yaml: { parse: loadYaml },
    javascript: { parse: rejectExecutableFrontMatter },
    js: { parse: rejectExecutableFrontMatter },
  },
};

function isSiteRelativeUrl(value) {
  return (
    typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')
  );
}

function isHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function sanitizeLink(href) {
  return isSiteRelativeUrl(href) || isHttpsUrl(href);
}

export function compileMarkdown(markdown) {
  const rendered = marked.parse(String(markdown), { async: false });
  return sanitizeHtml(rendered, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ['href', 'title'],
      img: ['src', 'alt', 'title'],
    },
    allowedSchemes: ['https'],
    allowedSchemesAppliedToAttributes: ['href', 'src'],
    allowProtocolRelative: false,
    nonTextTags: ['script', 'style', 'textarea', 'option', 'svg', 'iframe'],
    transformTags: {
      a: (_tagName, attributes) => {
        const nextAttributes = { ...attributes };
        if (nextAttributes.href && !sanitizeLink(nextAttributes.href)) delete nextAttributes.href;
        return { tagName: 'a', attribs: nextAttributes };
      },
      img: (_tagName, attributes) => ({
        tagName: 'img',
        attribs: {
          ...attributes,
          ...(isSiteRelativeUrl(attributes.src) ? {} : { src: undefined }),
          ...(typeof attributes.alt === 'string' && attributes.alt.trim() ? {} : { alt: undefined }),
        },
      }),
    },
    exclusiveFilter: frame =>
      frame.tag === 'img' &&
      (!isSiteRelativeUrl(frame.attribs.src) ||
        typeof frame.attribs.alt !== 'string' ||
        !frame.attribs.alt.trim()),
  });
}

export function toProjectIndex(projects) {
  return projects.map(({ bodyHtml, ...metadata }) => metadata);
}

export async function writeProjectArtifacts(projects, outputDir) {
  if (!Array.isArray(projects)) throw new TypeError('projects must be an array');
  const seenSlugs = new Set();
  for (const project of projects) {
    if (!project || typeof project.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(project.slug)) {
      throw new Error('project slug must be a safe lowercase slug');
    }
    if (seenSlugs.has(project.slug)) throw new Error(`duplicate project slug: ${project.slug}`);
    if (typeof project.bodyHtml !== 'string') throw new Error(`${project.slug}: bodyHtml must be a string`);
    seenSlugs.add(project.slug);
  }

  const targetDir = path.resolve(outputDir);
  const parentDir = path.dirname(targetDir);
  await mkdir(parentDir, { recursive: true });
  const temporaryDir = await mkdtemp(path.join(parentDir, '.software-content-'));
  const backupDir = `${temporaryDir}.previous`;
  let targetMoved = false;
  let temporaryMoved = false;

  try {
    const detailDir = path.join(temporaryDir, 'projects');
    await mkdir(detailDir);
    await writeFile(
      path.join(temporaryDir, 'projects-index.json'),
      `${JSON.stringify(toProjectIndex(projects), null, 2)}\n`,
      'utf8',
    );
    await Promise.all(
      projects.map(project =>
        writeFile(
          path.join(detailDir, `${project.slug}.json`),
          `${JSON.stringify(project, null, 2)}\n`,
          'utf8',
        ),
      ),
    );

    try {
      await stat(targetDir);
      await rename(targetDir, backupDir);
      targetMoved = true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }

    try {
      await rename(temporaryDir, targetDir);
      temporaryMoved = true;
    } catch (error) {
      if (targetMoved) await rename(backupDir, targetDir);
      targetMoved = false;
      throw error;
    }

    if (targetMoved) {
      await rm(backupDir, { recursive: true, force: true });
      targetMoved = false;
    }
  } finally {
    if (!temporaryMoved) await rm(temporaryDir, { recursive: true, force: true });
    if (targetMoved) await rename(backupDir, targetDir);
  }
}

export async function loadProjects(contentDir) {
  const entries = await readdir(contentDir, { withFileTypes: true });
  const markdownFiles = entries
    .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
    .map(entry => entry.name)
    .sort();

  const parsedFiles = await Promise.all(
    markdownFiles.map(async filename => {
      const sourceFile = path.join(contentDir, filename);
      let parsed;
      try {
        parsed = matter(await readFile(sourceFile, 'utf8'), frontMatterOptions);
      } catch (error) {
        throw new Error(`${filename}: front matter could not be parsed: ${error.message}`, { cause: error });
      }
      if (typeof parsed.content !== 'string' || !parsed.content.trim()) {
        throw new Error(`${filename}: body must contain non-empty Markdown`);
      }
      return { filename, rawMeta: parsed.data, markdown: parsed.content };
    }),
  );

  const firstFileForSlug = new Map();
  for (const { filename, rawMeta } of parsedFiles) {
    if (typeof rawMeta?.slug !== 'string') continue;
    const previousFile = firstFileForSlug.get(rawMeta.slug);
    if (previousFile) {
      throw new Error(`${filename}: slug duplicates project declared in ${previousFile}`);
    }
    firstFileForSlug.set(rawMeta.slug, filename);
  }

  const projects = parsedFiles.map(({ filename, rawMeta, markdown }) => ({
    ...validateProjectMeta(rawMeta, filename),
    bodyHtml: compileMarkdown(markdown),
  }));

  return projects.sort(
    (left, right) =>
      left.order - right.order || (left.slug < right.slug ? -1 : left.slug > right.slug ? 1 : 0),
  );
}
