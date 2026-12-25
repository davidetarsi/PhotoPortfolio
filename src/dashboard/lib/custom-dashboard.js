/**
 * The fork's optional custom/dashboard.jsx (docs/dashboard-extensions.md).
 * import.meta.glob returns {} when the file does not exist: forks without it change nothing.
 */
const found = import.meta.glob('/custom/dashboard.{js,jsx}', { eager: true });

export const customDashboard = Object.values(found)[0];
