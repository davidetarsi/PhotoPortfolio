// Admin dashboard background. Leave empty string for no background;
// otherwise, the URL of a photo already uploaded to your bucket.
export const adminConfig = {
  backgroundImageUrl: '', // e.g. 'https://pub-xxxxxxxx.r2.dev/_config/admin_background.webp'
  // true: the dashboard manages album categories and featured albums. Off by default:
  // the template's own pages do not show them yet; a custom page or theme that does
  // turns them on. See CUSTOMIZING.md.
  categories: false,
  // A number: under "Featured", the dashboard says phones show only the first n featured
  // albums. Set it when your pages do that; leave it out otherwise.
  // featuredOnPhones: 3,
  // false: the Site screen leaves out "Home image", for a site whose home page shows none.
  // homeImage: false,
};
