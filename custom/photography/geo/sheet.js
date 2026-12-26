/**
 * The phone's chart is a fixed sheet (Davide, 25/12/2026; docs/design/carta-telefono-fissa.md):
 * the composition he approved at 412 × 772 px, grown or shrunk as a whole to fit the screen.
 * The sheet is centred across and starts at the top; what is left over is open sea.
 */

/** The phone the sheet was drawn and approved on, in px. */
export const SHEET = Object.freeze({ width: 412, height: 772 });

/**
 * Where the sheet lies on the stage, and how much it is grown (`unit`, px per sheet px).
 * With the sheet off it is the whole stage at unit 1, so computers keep their chart.
 * @param {{width: number, height: number}} stage
 * @param {boolean} on
 * @param {{width: number, height: number}} [sheet] - Another page may have its own sheet.
 * @returns {{left: number, top: number, width: number, height: number, unit: number}}
 */
export function sheetFrame(stage, on, sheet = SHEET) {
  if (!on) return { left: 0, top: 0, width: stage.width, height: stage.height, unit: 1 };
  const unit = Math.min(stage.width / sheet.width, stage.height / sheet.height);
  const width = sheet.width * unit;
  return { left: (stage.width - width) / 2, top: 0, width, height: sheet.height * unit, unit };
}
