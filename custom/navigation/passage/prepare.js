import { loadSoftware } from '../../software/data/public.js';
import { albumComposition } from '../../data/photography-layout.config.js';
import { drawingImage } from './draw.js';
import { leaveArrival } from './arrival.js';
import { Passage } from './Passage.jsx';

/**
 * Asks for the other page and its files while the menu is open, so they are in the browser's
 * cache when the page changes. Only a help: what fails here is asked again by the page itself.
 */
async function warmUp(href) {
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

/**
 * Gets the passage ready: its code (this file), the projects, the drawing of the board.
 * @returns {Promise<object | null>} null when there is nothing to show: a plain change of page.
 */
export async function preparePassage() {
  warmUp('/software');
  const phone = window.matchMedia(albumComposition.sheetQuery).matches;
  const [data, drawing] = await Promise.all([loadSoftware(), drawingImage(phone ? 'phone' : 'desktop')]);
  return data.projects.ok ? { Passage, data, drawing, leaveArrival } : null;
}
