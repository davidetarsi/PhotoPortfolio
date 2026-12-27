import { softwareArrival } from '../../software/data/arrival.js';
import { loadSoftware } from '../../software/data/public.js';
import { albumComposition } from '../../data/photography-layout.config.js';
import { drawingImage } from './draw.js';
import { Passage } from './Passage.jsx';
import { warmUp } from './warm-up.js';

/**
 * Gets the passage ready: its code (this file), the projects, the drawing of the board.
 * @returns {Promise<object | null>} null when there is nothing to show: a plain change of page.
 */
export async function preparePassage() {
  warmUp('/software');
  const phone = window.matchMedia(albumComposition.sheetQuery).matches;
  const [data, drawing] = await Promise.all([loadSoftware(), drawingImage(phone ? 'phone' : 'desktop')]);
  return data.projects.ok ? { Passage, data, drawing, leaveArrival: softwareArrival.leave } : null;
}
