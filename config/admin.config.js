import { albumComposition } from '../custom/data/photography-layout.config.js';

// Options of the admin dashboard.
export const adminConfig = {
  // true: the dashboard manages album categories and featured albums. On for this site:
  // the photography chart and the catalogue filters use them. See CUSTOMIZING.md.
  categories: true,
  // Phones show only the first featured albums on the chart: the dashboard says how many.
  featuredOnPhones: albumComposition.compactVisible,
  // The home page goes straight to the photography chart, which shows no home image:
  // the Site screen leaves "Home image" out (Davide, 14/12/2026).
  homeImage: false,
};
