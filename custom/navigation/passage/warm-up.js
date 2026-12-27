/**
 * Asks for the other page and its files while the menu is open, so they are in the browser's
 * cache when the page changes. Only a help: what fails here is asked again by the page itself.
 */
export async function warmUp(href) {
  try {
    const response = await fetch(href);
    if (!response.ok) return;
    const page = new DOMParser().parseFromString(await response.text(), 'text/html');
    const files = page.querySelectorAll('script[src], link[rel="modulepreload"], link[rel="stylesheet"]');
    for (const file of files) {
      const url = new URL(file.getAttribute('src') ?? file.getAttribute('href'), window.location.origin);
      if (url.origin === window.location.origin) fetch(url).catch(() => {});
    }
  } catch {
    /* Offline or refused. */
  }
}
