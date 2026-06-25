export interface Vec {
  x: number;
  y: number;
}

export interface Terrain {
  width: number;
  height: number;
  heights: number[];
  version: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Bottom pixels to keep clear of terrain so the bottom controls panel
 * (steppers + sliders + safe-area inset, up to ~170 px) never overlaps a cannon.
 * Generous margin so it holds for all device sizes and orientations.
 */
const SAFE_BOTTOM_PX = 185;

export function generateTerrain(width: number, height: number): Terrain {
  const w = Math.max(2, Math.ceil(width));
  const heights: number[] = new Array(w + 1);

  const base = height * 0.6;
  const amp = height * 0.22;
  const maxGroundY = height - SAFE_BOTTOM_PX;

  const p1 = Math.random() * Math.PI * 2;
  const p2 = Math.random() * Math.PI * 2;
  const p3 = Math.random() * Math.PI * 2;
  // Lower base frequencies so the battlefield reads as long, sweeping
  // valleys and hills rather than tight bumps (especially in landscape).
  const f1 = 0.004 + Math.random() * 0.004;
  const f2 = 0.015 + Math.random() * 0.015;
  const f3 = 0.045 + Math.random() * 0.035;
  const a1 = 0.65 + Math.random() * 0.25;
  const a2 = 0.26 + Math.random() * 0.15;
  const a3 = 0.1 + Math.random() * 0.1;

  for (let x = 0; x <= w; x++) {
    let h =
      base +
      Math.sin(x * f1 + p1) * amp * a1 +
      Math.sin(x * f2 + p2) * amp * a2 +
      Math.sin(x * f3 + p3) * amp * a3;
    h = clamp(h, height * 0.3, maxGroundY);
    heights[x] = h;
  }

  // Level off small platforms under the two cannon positions.
  const pads = [Math.round(w * 0.1), Math.round(w * 0.9)];
  for (const cx of pads) {
    const start = Math.max(0, cx - 22);
    const end = Math.min(w, cx + 22);
    let avg = 0;
    let n = 0;
    for (let x = start; x <= end; x++) {
      avg += heights[x] ?? base;
      n++;
    }
    avg = Math.min(avg / Math.max(1, n), maxGroundY);
    for (let x = start; x <= end; x++) {
      const dx = Math.abs(x - cx) / 22;
      const t = clamp(1 - dx, 0, 1);
      heights[x] = Math.min(
        (heights[x] ?? avg) * (1 - t) + avg * t,
        maxGroundY,
      );
    }
  }

  return { width: w, height, heights, version: 0 };
}

export function groundYAt(t: Terrain, x: number): number {
  const last = t.heights.length - 1;
  if (x <= 0) return t.heights[0] ?? t.height;
  if (x >= last) return t.heights[last] ?? t.height;
  const i = Math.floor(x);
  const f = x - i;
  const a = t.heights[i] ?? t.height;
  const b = t.heights[i + 1] ?? a;
  return a + (b - a) * f;
}

export function craterAt(
  t: Terrain,
  cx: number,
  radius: number,
  depth: number,
): void {
  const start = Math.max(0, Math.floor(cx - radius));
  const end = Math.min(t.heights.length - 1, Math.ceil(cx + radius));
  for (let x = start; x <= end; x++) {
    const dx = (x - cx) / radius;
    if (Math.abs(dx) > 1) continue;
    const carve = depth * Math.sqrt(1 - dx * dx);
    t.heights[x] = Math.min(t.height - 2, (t.heights[x] ?? t.height) + carve);
  }
  t.version++;
}

export function terrainPath(t: Terrain): string {
  const last = t.heights.length - 1;
  let d = `M0 ${(t.heights[0] ?? t.height).toFixed(1)}`;
  for (let x = 2; x < last; x += 2) {
    d += ` L${x} ${(t.heights[x] ?? t.height).toFixed(1)}`;
  }
  d += ` L${t.width} ${(t.heights[last] ?? t.height).toFixed(1)}`;
  d += ` L${t.width} ${t.height} L0 ${t.height} Z`;
  return d;
}

/** Static decorative background ridge (does not affect gameplay). */
export function ridgePath(
  width: number,
  height: number,
  baseFrac: number,
  ampFrac: number,
  seed: number,
): string {
  const base = height * baseFrac;
  const amp = height * ampFrac;
  let d = `M0 ${height}`;
  for (let x = 0; x <= width; x += 6) {
    const y =
      base +
      Math.sin(x * 0.008 + seed) * amp +
      Math.sin(x * 0.021 + seed * 1.7) * amp * 0.4;
    d += ` L${x.toFixed(0)} ${y.toFixed(1)}`;
  }
  d += ` L${width} ${height} Z`;
  return d;
}
