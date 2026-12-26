import { useEffect, useState } from 'react';
import { menuMotion } from './motion.js';

/**
 * The entrance of a page ("the chart being marked", the chips mounting on the board): true from
 * the moment the page first shows until its sequence is over, once per page load and only where
 * the system allows motion.
 * @param {boolean} revealed
 * @param {number} ms - How long the sequence lasts.
 * @returns {boolean}
 */
export function useEntrance(revealed, ms) {
  const [phase, setPhase] = useState('waiting');
  if (revealed && phase === 'waiting') setPhase(menuMotion() ? 'playing' : 'done');
  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const timer = setTimeout(() => setPhase('done'), ms);
    return () => clearTimeout(timer);
  }, [phase, ms]);
  return phase === 'playing';
}
