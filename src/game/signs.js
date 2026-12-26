// The signs of the friends: how each of them slides, at a glance and without a word. They are on the ice at
// their feet, on their stars (scripts/game-art/company.py paints the same ones) and wherever they are explained.
const line = (path) => `<path d="${path}" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (path) => `<path d="${path}" fill="#fff"/>`;

const SIGNS = {
  /** The same way as you. */
  orange: line("m6 7.2 4.8 4.8L6 16.8M13.2 7.2 18 12l-4.8 4.8"),
  /** The other way. */
  blue: line("M9 7.4 4.4 12 9 16.6M15 7.4l4.6 4.6-4.6 4.6"),
  /** The same as before: the mark that is put for it in a list. */
  purple: shape("M8.3 5.9c1.3-.5 2.7.4 2.7 1.9 0 3.9-1.9 7.6-4.6 10.1-.7.6-1.6-.1-1.2-.9 1.5-2.9 2.3-5.9 2.1-9.1 0-.9.3-1.7 1-2zM16.3 5.9c1.3-.5 2.7.4 2.7 1.9 0 3.9-1.9 7.6-4.6 10.1-.7.6-1.6-.1-1.2-.9 1.5-2.9 2.3-5.9 2.1-9.1 0-.9.3-1.7 1-2z"),
  /** Bang! */
  black: shape("m12 3 1.7 4.9 4.7-2.3-2.3 4.7L21 12l-4.9 1.7 2.3 4.7-4.7-2.3L12 21l-1.7-4.9-4.7 2.3 2.3-4.7L3 12l4.9-1.7-2.3-4.7 4.7 2.3z"),
};
const ARROW = line("M12 18.5V6M6.4 11.2 12 5.6l5.6 5.6");

/** The sign of this colour, or, where a friend is known to slide next, the arrow that points there. */
export const sign = (color, dir = null) => `<svg viewBox="0 0 24 24" aria-hidden="true">${
  dir === null ? SIGNS[color] : `<g transform="rotate(${dir * 90} 12 12)">${ARROW}</g>`}</svg>`;
