/**
 * Small line icons, drawn inline (no external files, compatible with the CSP). The menu's
 * icons are drawn in the same 4–20 box, centred, so they look the same size side by side.
 */
const PATHS = {
  albums: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  site: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z',
  messages: 'M4 5.5h16v13H4zM4 5.5l8 6.5 8-6.5',
  heart:
    'M12 19.5C7 16.3 4 13 4 9.2 4 6.6 5.9 4.8 8.2 4.8c1.6 0 3 .9 3.8 2.3.8-1.4 2.2-2.3 3.8-2.3 2.3 0 4.2 1.8 4.2 4.4 0 3.8-3 7.1-8 10.3z',
  categories: 'M4 11.5V4h7.5l8.5 8.5-7.5 7.5L4 11.5zM8 8h.01',
  upload: 'M12 16V4M7 9l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
  star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
};

/**
 * @param {{name?: keyof PATHS, path?: string, size?: number}} props - `path`: a drawing of one's
 *   own (the `d` of an SVG path in a 24×24 box), for the sections a fork adds.
 */
export function Icon({ name, path = PATHS[name], size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}
