import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Icon } from './Icon.jsx';

// The points a path goes through (ends and control points; an arc counts by its ends).
function points(d) {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+/g);
  const sizes = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, a: 7, z: 0 };
  const found = [];
  let x = 0;
  let y = 0;
  let command = null;
  for (let i = 0; i < tokens.length;) {
    if (/[a-zA-Z]/.test(tokens[i])) command = tokens[i++];
    const lower = command.toLowerCase();
    const relative = command === lower;
    const args = tokens.slice(i, i + sizes[lower]).map(Number);
    i += sizes[lower];
    if (lower === 'z') continue;
    const at = (px, py) => (relative ? [x + px, y + py] : [px, py]);
    if (lower === 'h') x = relative ? x + args[0] : args[0];
    else if (lower === 'v') y = relative ? y + args[0] : args[0];
    else {
      for (let k = lower === 'a' ? 5 : 0; k < args.length; k += 2) found.push(at(args[k], args[k + 1]));
      [x, y] = found.at(-1);
    }
    found.push([x, y]);
  }
  return found;
}

function bounds(name) {
  const { container } = render(<Icon name={name} />);
  const all = points(container.querySelector('path').getAttribute('d'));
  const xs = all.map(([px]) => px);
  const ys = all.map(([, py]) => py);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

describe('Icon', () => {
  // The five icons of the dashboard menu sit side by side: drawn in the same box, centred,
  // so they look the same size on the same line (Davide, 14/12/2026).
  it.each(['albums', 'categories', 'site', 'messages', 'heart'])('draws %s in the menu box', name => {
    const box = bounds(name);
    expect(box.left).toBeGreaterThanOrEqual(4);
    expect(box.right).toBeLessThanOrEqual(20);
    expect(box.top).toBeGreaterThanOrEqual(4);
    expect(box.bottom).toBeLessThanOrEqual(20);
    expect(Math.max(box.right - box.left, box.bottom - box.top)).toBeGreaterThanOrEqual(15);
    expect(Math.abs((box.left + box.right) / 2 - 12)).toBeLessThanOrEqual(1);
    expect(Math.abs((box.top + box.bottom) / 2 - 12)).toBeLessThanOrEqual(1);
  });
});
