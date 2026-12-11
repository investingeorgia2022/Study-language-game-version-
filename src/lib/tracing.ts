// Scores a finger-drawn letter against the letter's own shape (pure, testable).
// Both shapes are square grids of filled cells; a cell counts as matched when the other shape is within `tol` cells.
export const TRACE_GRID = 48;
export const TRACE_PASS = 70;

function near(mask: Uint8Array, size: number, x: number, y: number, tol: number) {
  for (let dy = -tol; dy <= tol; dy++) for (let dx = -tol; dx <= tol; dx++) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < size && ny < size && mask[ny * size + nx]) return true;
  }
  return false;
}
function share(a: Uint8Array, b: Uint8Array, size: number, tol: number) {
  let total = 0, hit = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (a[y * size + x]) { total++; if (near(b, size, x, y, tol)) hit++; }
  return total ? hit / total : 0;
}
/** coverage = how much of the letter was drawn; accuracy = how much of the drawing lies on the letter; score = the lower of the two (0–100). */
export function traceScore(target: Uint8Array, drawn: Uint8Array, size = TRACE_GRID, tol = 3) {
  const coverage = Math.round(share(target, drawn, size, tol) * 100);
  const accuracy = Math.round(share(drawn, target, size, tol) * 100);
  return { coverage, accuracy, score: Math.min(coverage, accuracy) };
}
/** Reduce a canvas's pixels (RGBA) to a size×size grid of filled cells. */
export function toMask(rgba: Uint8ClampedArray, width: number, height: number, size = TRACE_GRID): Uint8Array {
  const out = new Uint8Array(size * size);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
    if ((rgba[(y * width + x) * 4 + 3] ?? 0) > 60) out[Math.min(size - 1, Math.floor((y / height) * size)) * size + Math.min(size - 1, Math.floor((x / width) * size))] = 1;
  return out;
}
