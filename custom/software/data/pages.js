// The addresses of the software pages, for the Worker: titles, descriptions and photos of the
// shared links, and the sitemap (docs/dashboard-extensions.md). Bundled in the Worker, so it
// imports nothing.

/**
 * @param {{tagline: string, projects: Array}} doc - The published document.
 * @returns {Array<{path: string, title: string, description: string, photo: {slug: string, name: string} | null}>}
 */
export function softwarePages({ tagline, projects }) {
  return [
    { path: '/software', title: 'Software', description: tagline, photo: null },
    ...projects.map(({ slug, title, summary, blocks }) => {
      const first = blocks.find(({ type }) => type === 'photo');
      return {
        path: `/software/${slug}`,
        title,
        description: summary,
        photo: first ? { slug, name: first.name } : null,
      };
    }),
  ];
}
