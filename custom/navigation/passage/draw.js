import desktopDrawing from '../../software/board/generated/board-desktop.svg?raw';
import phoneDrawing from '../../software/board/generated/board-phone.svg?raw';
import drawing from '../../software/board/generated/traces.json';
import { DRAWINGS } from '../../software/board/layout.js';
import { COOLING_AT, PASSAGE_MS, chipAt, passagePlan, tileAt, traceAt } from './timeline.js';

const SVG = { desktop: desktopDrawing, phone: phoneDrawing };
/** The light at the head of a trace, as a share of it. */
const SPARK = 0.07;
const MAX_DENSITY = 2;

/** The still drawing of the board as an image, decoded and ready to be drawn. */
export async function drawingImage(name) {
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(SVG[name])}`;
  await image.decode();
  return image;
}

function canvasOf({ width, height }, density) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  return canvas;
}

/** Adds the part of a trace between two lengths to the current path; returns the box it fills. */
function addPart(context, { points }, from, to) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (method, x, y) => {
    context[method](x, y);
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  };
  let done = 0;
  let started = false;
  for (let index = 1; index < points.length && done < to; index += 1) {
    const [x, y] = points[index - 1];
    const [u, v] = points[index];
    const size = Math.hypot(u - x, v - y);
    const a = Math.max(0, (from - done) / size);
    const b = Math.min(1, (to - done) / size);
    if (a < 1 && b > a) {
      if (!started) add('moveTo', x + (u - x) * a, y + (v - y) * a);
      started = true;
      add('lineTo', x + (u - x) * b, y + (v - y) * b);
    }
    done += size;
  }
  return box;
}

/** The board without its chips, drawn once: the tiles are cut out of it. */
function groundOf({ stage, background, chips }, image, density, color) {
  const canvas = canvasOf(stage, density);
  const context = canvas.getContext('2d');
  if (!context) return null;
  const { width, height } = DRAWINGS[background.drawing];
  context.setTransform(density, 0, 0, density, 0, 0);
  context.drawImage(
    image,
    background.left,
    background.top,
    width * background.scale,
    height * background.scale,
  );
  context.lineJoin = 'round';
  context.lineWidth = 1.5;
  context.fillStyle = color('--personal-bg');
  for (const { ref, left, top, scale } of chips) {
    context.setTransform(density * scale, 0, 0, density * scale, left * density, top * density);
    for (const { points } of drawing[background.drawing].fans[ref]) {
      context.strokeStyle = color('--personal-board-fan');
      context.beginPath();
      points.forEach(([x, y], index) => context[index ? 'lineTo' : 'moveTo'](x, y));
      context.stroke();
      context.strokeStyle = color('--personal-board-via');
      context.beginPath();
      context.arc(...points.at(-1), 3.2, 0, 7);
      context.fill();
      context.stroke();
    }
  }
  return canvas;
}

const PIECES = { title: '.board__title', all: '.board__all', menu: '.board-menu' };

/**
 * Plays the passage inside `root`, which holds a still board (Passage.jsx). Every trace is drawn
 * once, adding only its new piece at each frame, and the lights have a canvas of their own that
 * clears small boxes: with whole redraws WebKit made 9 frames a second on a phone, not 40.
 * @param {object} options
 * @param {HTMLElement} options.root
 * @param {object} options.layout - boardLayout of the board in `root`.
 * @param {HTMLImageElement} options.image - From drawingImage.
 * @param {() => void} options.onDone - Once, when the board is whole.
 * @returns {() => void} Stops it.
 */
export function runPassage({ root, layout, image, onDone }) {
  const density = Math.min(MAX_DENSITY, window.devicePixelRatio || 1);
  const style = getComputedStyle(root);
  const color = name => style.getPropertyValue(name).trim();
  const ground = groundOf(layout, image, density, color);
  let frame = 0;
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    cancelAnimationFrame(frame);
    clearTimeout(late);
    onDone();
  };
  // Frames stop in a tab left behind: the page changes anyway.
  const late = setTimeout(finish, ground ? PASSAGE_MS + 1500 : 0);

  const layer = name => {
    const canvas = canvasOf(layout.stage, density);
    canvas.dataset.layer = name;
    canvas.style.width = `${layout.stage.width}px`;
    canvas.style.height = `${layout.stage.height}px`;
    root.append(canvas);
    return canvas.getContext('2d');
  };
  const canvases = ground ? ['ground', 'traces', 'lights'].map(layer) : [];
  const [tilesContext, tracesContext, lightsContext] = canvases;

  if (ground) {
    const plan = passagePlan(layout, drawing);
    const tiles = plan.tiles.map(tile => {
      const [left, top] = [tile.left, tile.top].map(value => Math.round(value * density));
      return {
        ...tile,
        box: [
          left,
          top,
          Math.round((tile.left + tile.width) * density) - left,
          Math.round((tile.top + tile.height) * density) - top,
        ],
      };
    });
    const live = new Set(plan.traces.map(trace => ({ ...trace, done: 0 })));
    const waiting = new Map(
      Object.entries(plan.pieces).map(([name, piece]) => [
        root.querySelector(PIECES[name] ?? `[data-board-chip="${name}"]`),
        piece,
      ]),
    );
    const lights = [];
    let pending = tiles;
    for (const context of [tracesContext, lightsContext]) {
      context.setTransform(density, 0, 0, density, 0, 0);
      context.lineJoin = 'round';
    }
    tracesContext.strokeStyle = color('--personal-accent');
    tracesContext.fillStyle = color('--personal-bg');
    lightsContext.strokeStyle = color('--personal-board-light-hot');

    const layTiles = t => {
      pending = pending.filter(tile => {
        const alpha = tileAt(tile, t);
        if (alpha === 0) return true;
        tilesContext.clearRect(...tile.box);
        tilesContext.globalAlpha = alpha;
        tilesContext.drawImage(ground, ...tile.box, ...tile.box);
        return alpha < 1;
      });
    };
    const drawTraces = t => {
      for (const box of lights.splice(0)) lightsContext.clearRect(...box);
      for (const trace of live) {
        const { drawn, glow } = traceAt(trace, t);
        if (drawn === 0) continue;
        const head = drawn * trace.length;
        tracesContext.globalAlpha = glow;
        tracesContext.lineWidth = trace.width;
        tracesContext.beginPath();
        addPart(tracesContext, trace, trace.done, head);
        tracesContext.stroke();
        trace.done = head;
        if (drawn === 1) {
          tracesContext.beginPath();
          tracesContext.arc(...trace.points.at(-1), trace.width * 1.9, 0, 7);
          tracesContext.fill();
          tracesContext.stroke();
          live.delete(trace);
          continue;
        }
        lightsContext.lineWidth = trace.width * 2;
        lightsContext.beginPath();
        const [x, y, u, v] = addPart(lightsContext, trace, Math.max(0, head - SPARK * trace.length), head);
        lightsContext.stroke();
        const around = trace.width * 2 + 2;
        lights.push([x - around, y - around, u - x + 2 * around, v - y + 2 * around]);
      }
    };
    const mount = t => {
      for (const [element, piece] of waiting) {
        if (!chipAt(piece, t)) continue;
        element?.setAttribute('data-in', '');
        waiting.delete(element);
      }
    };

    let start;
    const step = now => {
      start ??= now;
      const t = now - start;
      layTiles(t);
      drawTraces(Math.min(t, PASSAGE_MS));
      mount(t);
      if (t >= COOLING_AT) root.setAttribute('data-cooling', '');
      if (t >= PASSAGE_MS) finish();
      else frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  return () => {
    over = true;
    cancelAnimationFrame(frame);
    clearTimeout(late);
    for (const { canvas } of canvases) canvas.remove();
  };
}
