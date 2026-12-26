import { sheetFrame } from '../../photography/geo/sheet.js';

/**
 * Where everything stands on the board, in px of the stage. The page and the passage from the
 * photography page draw from the same layout, so the change of page does not show.
 */

/** The two drawings of the board (generated/), in their own px. */
export const DRAWINGS = Object.freeze({
  desktop: Object.freeze({ width: 1280, height: 800 }),
  phone: Object.freeze({ width: 390, height: 750 }),
});
/** The lowest the board gets, on low screens and big zooms. */
export const MIN_STAGE_HEIGHT = 360;

const CHIP = 210;
const PHONE_CHIP = 150;
// Shares of the stage on computers: the same spots as the first islands of the chart.
const SPOTS = [
  { ref: 'U1', x: 0.11719, y: 0.5 },
  { ref: 'U2', x: 0.31172, y: 0.29125 },
  { ref: 'U3', x: 0.5, y: 0.5875 },
];
const DECORATIVE = [
  { ref: 'U4', x: 890 / 1280, y: 214 / 800, width: 120, height: 112 },
  { ref: 'U5', x: 1082 / 1280, y: 460 / 800, width: 140, height: 104 },
];
const PHONE_CHIPS = [
  { ref: 'U1', left: 206, top: 150, width: PHONE_CHIP, height: PHONE_CHIP },
  { ref: 'U2', left: 30, top: 270, width: PHONE_CHIP, height: PHONE_CHIP },
  { ref: 'U3', left: 206, top: 390, width: PHONE_CHIP, height: PHONE_CHIP },
  { ref: 'U4', left: 60, top: 560, width: 48, height: 40, decorative: true },
];
// The heights leave room for a tagline on two lines.
const TITLE = { left: 32, top: 30, width: 545, height: 166 };
const SMALL_TITLE = { left: 16, top: 14, width: 338, height: 116 };
const MENU = { right: 32, bottom: 37, width: 150, height: 92 };
const SMALL_MENU = { right: 28, bottom: 22, width: 135, height: 79 };
const PINS = 10;
const GAP = 8;

const clamp = (min, value, max) => Math.min(max, Math.max(min, value));

/** @returns {{left: number, top: number, scale: number, drawing: string}} The drawing, over the whole stage. */
function cover(stage, drawing) {
  const { width, height } = DRAWINGS[drawing];
  const scale = Math.max(stage.width / width, stage.height / height);
  return {
    drawing,
    left: (stage.width - width * scale) / 2,
    top: (stage.height - height * scale) / 2,
    scale,
  };
}

const place = ({ left, top, width, height }, unit, dx = 0) => ({
  left: dx + left * unit,
  top: top * unit,
  width: width * unit,
  height: height * unit,
  scale: unit,
});
const corner = ({ right, bottom, width, height }, unit, frame, stage) => ({
  left: frame.left + frame.width - (right + width) * unit,
  top: stage.height - (bottom + height) * unit,
  width: width * unit,
  height: height * unit,
  scale: unit,
});

/** Phones held upright: the approved sheet, grown or shrunk as a whole. */
function phoneLayout(stage) {
  const frame = sheetFrame(stage, true, DRAWINGS.phone);
  const { unit } = frame;
  return {
    kind: 'phone',
    background: cover(stage, 'phone'),
    chips: PHONE_CHIPS.map(({ ref, decorative = false, ...box }) => ({
      ref,
      decorative,
      ...place(box, unit, frame.left),
    })),
    title: place(SMALL_TITLE, unit, frame.left),
    menu: corner(SMALL_MENU, unit, frame, stage),
  };
}

/** Low screens and big zooms: the three projects in a row between the title and the menu. */
function lowLayout(stage) {
  const title = { ...place(SMALL_TITLE, 1), width: Math.min(TITLE.width, stage.width - 32) };
  const menu = corner(SMALL_MENU, 1, { left: 0, width: stage.width }, stage);
  const from = title.top + title.height + GAP;
  const room = menu.top - GAP - from;
  const gap = 12;
  const size = Math.min(CHIP, room, (stage.width - 32 - 2 * gap) / 3);
  const left = (stage.width - 3 * size - 2 * gap) / 2;
  return {
    kind: 'low',
    background: cover(stage, 'desktop'),
    chips: SPOTS.map(({ ref }, index) => ({
      ref,
      decorative: false,
      left: left + index * (size + gap),
      top: from + (room - size) / 2,
      width: size,
      height: size,
      scale: size / CHIP,
    })),
    title,
    menu,
  };
}

function wideLayout(stage) {
  const scale = clamp(0.8, Math.min(stage.width / 1280, stage.height / 800), 1.4);
  const textScale = Math.max(0.9, scale);
  const title = place(TITLE, textScale);
  const belowTitle = title.top + title.height + GAP;
  return {
    kind: 'wide',
    background: cover(stage, 'desktop'),
    chips: [
      ...SPOTS.map(({ ref, x, y }) => {
        const left = x * stage.width;
        const underTitle = left < title.left + title.width;
        const size = CHIP * scale;
        const top = underTitle ? Math.max(belowTitle, y * stage.height) : y * stage.height;
        return { ref, decorative: false, left, top, width: size, height: size, scale };
      }),
      ...DECORATIVE.map(({ ref, x, y, width, height }) => ({
        ref,
        decorative: true,
        left: Math.min(x * stage.width, stage.width - (width + PINS) * scale),
        top: y * stage.height,
        width: width * scale,
        height: height * scale,
        scale,
      })),
    ],
    title,
    menu: corner(MENU, textScale, { left: 0, width: stage.width }, stage),
  };
}

/**
 * @param {{width: number, height: number}} screen - The room of the board, in px.
 * @param {{sheet?: boolean, compact?: boolean}} [modes] - The queries of photography-layout.config.js.
 * @returns {{
 *   kind: 'wide' | 'phone' | 'low',
 *   stage: {width: number, height: number},
 *   background: {drawing: 'desktop' | 'phone', left: number, top: number, scale: number},
 *   chips: Array<{ref: string, decorative: boolean, left: number, top: number, width: number, height: number, scale: number}>,
 *   title: {left: number, top: number, width: number, height: number, scale: number},
 *   menu: {left: number, top: number, width: number, height: number, scale: number},
 * }} `scale` is how much a thing is grown from its size in the approved drawing.
 */
export function boardLayout(screen, { sheet = false, compact = false } = {}) {
  const stage = { width: screen.width, height: Math.max(MIN_STAGE_HEIGHT, screen.height) };
  const arrange = sheet ? phoneLayout : compact ? lowLayout : wideLayout;
  return { stage, ...arrange(stage) };
}

/**
 * The size of a title on its chip: titles go up to 40 characters.
 * @param {string} title
 * @returns {'l' | 'm' | 's'}
 */
export function chipTitleSize(title) {
  if (title.length <= 12) return 'l';
  return title.length <= 20 ? 'm' : 's';
}
