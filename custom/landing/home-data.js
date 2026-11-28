export function selectFeaturedProjects(index, limit = 4) {
  const safeLimit = Number.isInteger(limit) && limit >= 0 ? limit : 4;
  if (!Array.isArray(index)) return [];
  return index.filter(project => project?.featured === true).slice(0, safeLimit);
}
