/**
 * Initial seed for site identity: the site and the dashboard start from it until the
 * first save from /admin. After that, name, bio, hero and links are edited from the
 * dashboard and R2 is the source of truth. `language` sets <html lang> and the date
 * format of the dashboard ('it' together with config/texts.it.js for Italian).
 */
export const siteConfig = {
  name: 'Photographer Name',
  bio: 'A short description of the photographer.',
  language: 'en',
  heroImage: null, // after upload: { album: 'album-name', name: 'photo.webp' }
  links: [
    // { url: 'https://instagram.com/...' },
    // { url: 'mailto:me@example.com', label: 'Write to me' },
  ],
  // true: a heart button in the full-screen photo, and a Hearts screen in the dashboard.
  // The Worker also needs HEARTS_RATE_LIMITER in wrangler.json: see CUSTOMIZING.md.
  hearts: false,
  // Cloudflare Web Analytics, off while cloudflareToken is empty. The token is the beacon
  // token from Cloudflare (Web Analytics → the site → JS snippet); hostname is the published
  // address, e.g. 'example.com': visits to staging or localhost are not counted.
  analytics: { cloudflareToken: '', hostname: '' },
  provider: 'r2',
  // Optional chaining: this file is imported by vite.config.js (Node environment)
  // where import.meta.env does not exist. Optional chaining prevents the error.
  r2PublicUrl: import.meta.env?.VITE_R2_PUBLIC_URL,
};
