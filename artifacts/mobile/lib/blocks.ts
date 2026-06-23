import { groundYAt, Terrain } from "./terrain";

export type BlockKind = "trunk" | "leaf" | "rock";

export interface BlockGrid {
  cell: number;
  cols: number;
  rows: number;
  cells: (BlockKind | null)[];
  version: number;
}

export interface BlockRect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: BlockKind;
}

export const BLOCK_CELL = 13;
/** Light destruction: small blast so it takes several shots to tunnel. */
export const BLOCK_BLAST_RADIUS = 17;

export function createBlockGrid(
  width: number,
  height: number,
  cell = BLOCK_CELL,
): BlockGrid {
  const cols = Math.ceil(width / cell) + 1;
  const rows = Math.ceil(height / cell) + 1;
  return { cell, cols, rows, cells: new Array(cols * rows).fill(null), version: 0 };
}

function setCell(g: BlockGrid, c: number, r: number, kind: BlockKind): void {
  if (c < 0 || c >= g.cols || r < 0 || r >= g.rows) return;
  g.cells[r * g.cols + c] = kind;
}

export function solidAt(g: BlockGrid, x: number, y: number): BlockKind | null {
  const c = Math.floor(x / g.cell);
  const r = Math.floor(y / g.cell);
  if (c < 0 || c >= g.cols || r < 0 || r >= g.rows) return null;
  return g.cells[r * g.cols + c] ?? null;
}

/** Clear cells whose center falls within the blast radius. Returns true if any were removed. */
export function damageBlocks(
  g: BlockGrid,
  cx: number,
  cy: number,
  radius: number,
): boolean {
  let changed = false;
  const c0 = Math.floor((cx - radius) / g.cell);
  const c1 = Math.floor((cx + radius) / g.cell);
  const r0 = Math.floor((cy - radius) / g.cell);
  const r1 = Math.floor((cy + radius) / g.cell);
  const r2 = radius * radius;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (c < 0 || c >= g.cols || r < 0 || r >= g.rows) continue;
      const i = r * g.cols + c;
      if (!g.cells[i]) continue;
      const px = (c + 0.5) * g.cell;
      const py = (r + 0.5) * g.cell;
      const dx = px - cx;
      const dy = py - cy;
      if (dx * dx + dy * dy <= r2) {
        g.cells[i] = null;
        changed = true;
      }
    }
  }
  if (changed) g.version++;
  return changed;
}

/** Flattened list of intact cells for rendering. */
export function blockRects(g: BlockGrid): BlockRect[] {
  const out: BlockRect[] = [];
  const s = g.cell;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const kind = g.cells[r * g.cols + c];
      if (!kind) continue;
      out.push({ x: c * s, y: r * s, w: s + 0.6, h: s + 0.6, kind });
    }
  }
  return out;
}

function colAt(g: BlockGrid, x: number): number {
  return Math.floor(x / g.cell);
}
function rowAt(g: BlockGrid, y: number): number {
  return Math.floor(y / g.cell);
}

/** A destructible rocky mound (mountain) sitting on the terrain. */
function addMountain(g: BlockGrid, t: Terrain, cx: number, halfWidthPx: number, peakPx: number): void {
  const startX = cx - halfWidthPx;
  const endX = cx + halfWidthPx;
  const c0 = colAt(g, startX);
  const c1 = colAt(g, endX);
  for (let c = c0; c <= c1; c++) {
    const x = (c + 0.5) * g.cell;
    const dx = (x - cx) / halfWidthPx;
    if (Math.abs(dx) > 1) continue;
    const gy = groundYAt(t, x);
    const colTop = gy - peakPx * Math.cos((dx * Math.PI) / 2); // dome profile
    const rTop = rowAt(g, colTop);
    const rBase = rowAt(g, gy);
    for (let r = rTop; r <= rBase; r++) {
      setCell(g, c, r, "rock");
    }
  }
}

/**
 * Populate destructible mountains across the battlefield. These are the only
 * obstacles: rocky mounds the player must arc over or tunnel through. Cannons
 * sit near x=0.1w and x=0.9w, so mountains stay in the central span and the
 * damage they take is permanent for the round.
 */
export function populateStructures(g: BlockGrid, t: Terrain): void {
  const w = t.width;

  // 2-3 mountains spread across the central battlefield.
  const count = 2 + (Math.random() < 0.5 ? 1 : 0);
  const used: number[] = [];
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < 40) {
    guard++;
    const cx = w * (0.28 + Math.random() * 0.44); // 0.28w .. 0.72w
    if (used.some((u) => Math.abs(u - cx) < w * 0.14)) continue;
    used.push(cx);
    const halfWidth = w * (0.05 + Math.random() * 0.035);
    const peak = t.height * (0.18 + Math.random() * 0.1);
    addMountain(g, t, cx, halfWidth, peak);
    placed++;
  }
}
