import { GRAVITY, SIM_DT, SIM_MAX_T, WIND_ACCEL } from "@/constants/game";

import { groundYAt, Terrain, Vec } from "./terrain";

export interface Target {
  x: number;
  y: number;
  r: number;
}

export type Outcome = "enemy" | "self" | "terrain" | "out";

export interface SimOpts {
  terrain: Terrain;
  wind: number;
  self: Target;
  enemy: Target;
  width: number;
  height: number;
}

export interface SimResult {
  points: Vec[];
  outcome: Outcome;
  impact: Vec;
}

function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function simulateShot(
  origin: Vec,
  velocity: Vec,
  opts: SimOpts,
): SimResult {
  const { terrain, wind, self, enemy, width, height } = opts;
  let px = origin.x;
  let py = origin.y;
  let vx = velocity.x;
  let vy = velocity.y;
  const windA = wind * WIND_ACCEL;
  const points: Vec[] = [{ x: px, y: py }];
  const maxSteps = Math.floor(SIM_MAX_T / SIM_DT);

  for (let s = 0; s < maxSteps; s++) {
    vx += windA * SIM_DT;
    vy += GRAVITY * SIM_DT;
    px += vx * SIM_DT;
    py += vy * SIM_DT;
    points.push({ x: px, y: py });

    if (dist2(px, py, enemy.x, enemy.y) <= enemy.r * enemy.r) {
      return { points, outcome: "enemy", impact: { x: px, y: py } };
    }
    if (s > 8 && dist2(px, py, self.x, self.y) <= self.r * self.r) {
      return { points, outcome: "self", impact: { x: px, y: py } };
    }
    if (px < -20 || px > width + 20 || py > height + 40) {
      return { points, outcome: "out", impact: { x: px, y: py } };
    }
    const gy = groundYAt(terrain, px);
    if (py >= gy) {
      return { points, outcome: "terrain", impact: { x: px, y: gy } };
    }
  }

  return { points, outcome: "out", impact: { x: px, y: py } };
}

/** Short trajectory used for the on-screen aiming guide. */
export function previewShot(
  origin: Vec,
  velocity: Vec,
  opts: SimOpts,
  steps: number,
): Vec[] {
  const { terrain, wind, width, height } = opts;
  let px = origin.x;
  let py = origin.y;
  let vx = velocity.x;
  let vy = velocity.y;
  const windA = wind * WIND_ACCEL;
  const out: Vec[] = [];
  const subPerStep = 6;
  for (let s = 0; s < steps; s++) {
    for (let k = 0; k < subPerStep; k++) {
      vx += windA * SIM_DT;
      vy += GRAVITY * SIM_DT;
      px += vx * SIM_DT;
      py += vy * SIM_DT;
    }
    out.push({ x: px, y: py });
    if (px < -20 || px > width + 20 || py > height + 40) break;
    if (py >= groundYAt(terrain, px)) break;
  }
  return out;
}
