/**
 * Initial seed for site identity: the site and the dashboard start from it until the
 * first save from /admin. After that, name, bio, hero and links are edited from the
 * dashboard and R2 is the source of truth. `language` sets <html lang> and the date
 * format of the dashboard ('it' together with config/texts.it.js for Italian).
 */
export const siteConfig = {
  name: 'Davide Tarsi',
  bio: 'Fotografo sportivo e di viaggio.',
  language: 'it',
  heroImage: { album: 'sport', name: '4x5-crop-7302.webp' },
  links: [
    // { url: 'https://instagram.com/...' },
    // { url: 'mailto:me@example.com', label: 'Write to me' },
  ],
  // true: a heart button in the full-screen photo, and a Hearts screen in the dashboard.
  // The Worker also needs HEARTS_RATE_LIMITER in wrangler.json: see CUSTOMIZING.md.
  hearts: true,
  // Cloudflare Web Analytics, off while cloudflareToken is empty. The token is the beacon
  // token from Cloudflare (Web Analytics → the site → JS snippet); hostname is the published
  // address, e.g. 'example.com': visits to staging or localhost are not counted.
  analytics: { cloudflareToken: '', hostname: '' },
  provider: 'r2',
  // Optional chaining: il file viene importato anche da vite.config.js (Node),
  // dove import.meta.env non esiste.
  r2PublicUrl: import.meta.env?.VITE_R2_PUBLIC_URL,
};
