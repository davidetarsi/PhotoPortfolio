/** Changes page. On its own so that tests can look at it: jsdom cannot leave a page. */
export function leaveTo(href) {
  window.location.assign(href);
}
