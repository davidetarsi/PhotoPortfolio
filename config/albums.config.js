// Initial albums seed: shown by the public site while R2 has no albums.json, and
// copied to R2 by the optional `npm run migrate`. After the first album saved from
// the dashboard, R2 is the source of truth.
export const albums = [
  {
    slug: 'sport',
    title: 'Sport',
    description: 'Foto sport',
    coverName: '4x5-crop-IMG_8689-.webp',
  },
  {
    slug: 'around-the-world',
    title: 'Around the world',
    description: 'Foto viaggio',
    coverName: '4x5-2637.webp',
  },
];
