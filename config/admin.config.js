import { albumComposition } from '../custom/data/photography-layout.config.js';

// Admin dashboard background. Leave empty string for no background;
// otherwise, the URL of a photo already uploaded to your bucket.
export const adminConfig = {
  backgroundImageUrl: 'https://pub-a7de17dec08048a281f2c978f99ed4ca.r2.dev/_config/admin_background.webp',
  // true: the dashboard manages album categories and featured albums. On for this site:
  // the photography chart and the catalogue filters use them. See CUSTOMIZING.md.
  categories: true,
  // Phones show only the first featured albums on the chart: the dashboard says how many.
  featuredOnPhones: albumComposition.compactVisible,
  // The home page goes straight to the photography chart, which shows no home image:
  // the Site screen leaves "Home image" out (Davide, 14/12/2026).
  homeImage: false,
};
