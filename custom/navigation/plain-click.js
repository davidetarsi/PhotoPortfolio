/**
 * Whether a click on a link is the page's to handle: the main button, no key held. The others
 * (new tab, new window, download) belong to the browser.
 * @param {MouseEvent | import('react').MouseEvent} event
 * @returns {boolean}
 */
export function isPlainPrimary(event) {
  return (
    !!event &&
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}
