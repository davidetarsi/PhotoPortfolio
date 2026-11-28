import { readFile } from 'node:fs/promises';
import path from 'node:path';

const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function readProjectPageEntries(
  indexFile = path.resolve('public/generated/software/projects-index.json'),
) {
  const json = await readFile(indexFile, 'utf8');
  const projects = JSON.parse(json);
  if (!Array.isArray(projects)) throw new TypeError('Software project index must be an array');

  return projects.map((project, index) => {
    const invalidEntry = field => {
      throw new TypeError(`Software project index entry ${index}: ${field} is required or invalid`);
    };
    if (!project || typeof project !== 'object' || Array.isArray(project)) invalidEntry('project');
    if (typeof project.slug !== 'string' || !SAFE_SLUG.test(project.slug)) invalidEntry('slug');
    if (typeof project.title !== 'string' || !project.title.trim()) invalidEntry('title');
    if (typeof project.summary !== 'string' || !project.summary.trim()) invalidEntry('summary');
    if (typeof project.cover !== 'string' || !project.cover.trim()) invalidEntry('cover');

    return {
      slug: project.slug,
      title: project.title,
      description: project.summary,
      image: project.cover,
    };
  });
}
