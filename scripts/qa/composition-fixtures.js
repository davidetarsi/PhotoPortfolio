const base = {
  maxVisible: 3,
  slots: [
    { x: 0.22, y: 0.35 },
    { x: 0.72, y: 0.22 },
    { x: 0.62, y: 0.72 },
  ],
  gap: 8,
  focusMargin: 4,
};

export function makeCompositionFixtures(mode = 'default') {
  const slots = base.slots.map(slot => ({ ...slot }));
  if (mode === 'collision') slots.splice(0, 3, { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 });
  else if (mode === 'edge') slots.splice(0, 3, { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 });
  else if (mode === 'invalid') slots[0] = { x: 1.1, y: -0.1 };
  else if (mode !== 'default') throw new TypeError(`unknown composition fixture mode: ${mode}`);
  return Object.freeze({ ...base, slots: Object.freeze(slots.map(Object.freeze)) });
}
