import { MAX_SPEED } from "@/constants/game";

import { simulateShot, SimOpts } from "./physics";
import { Vec } from "./terrain";

export type Difficulty = "easy" | "medium" | "hard";

export interface AimSolution {
  angleDeg: number;
  power: number;
}

const NOISE: Record<Difficulty, { a: number; p: number }> = {
  easy: { a: 9, p: 0.16 },
  medium: { a: 4.5, p: 0.085 },
  hard: { a: 1.5, p: 0.03 },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Search a grid of angle/power combinations, pick the shot that lands
 * closest to the enemy, then add difficulty-based aiming error.
 */
export function planAIShot(
  muzzleFor: (angleDeg: number) => Vec,
  facing: 1 | -1,
  opts: SimOpts,
  difficulty: Difficulty,
): AimSolution {
  let bestScore = Infinity;
  let bestAngle = 45;
  let bestPower = 0.6;

  for (let ang = 16; ang <= 80; ang += 2) {
    const ar = (ang * Math.PI) / 180;
    const origin = muzzleFor(ang);
    for (let pw = 0.32; pw <= 1.0; pw += 0.04) {
      const vel: Vec = {
        x: facing * Math.cos(ar) * pw * MAX_SPEED,
        y: -Math.sin(ar) * pw * MAX_SPEED,
      };
      const r = simulateShot(origin, vel, opts);
      let score: number;
      if (r.outcome === "enemy") {
        score = 0;
      } else {
        score =
          Math.hypot(r.impact.x - opts.enemy.x, r.impact.y - opts.enemy.y) +
          (r.outcome === "self" ? 600 : 0) +
          (r.outcome === "out" ? 220 : 0);
      }
      if (score < bestScore) {
        bestScore = score;
        bestAngle = ang;
        bestPower = pw;
      }
    }
  }

  const noise = NOISE[difficulty];
  const angle = clamp(bestAngle + (Math.random() * 2 - 1) * noise.a, 6, 85);
  const power = clamp(bestPower + (Math.random() * 2 - 1) * noise.p, 0.26, 1);
  return { angleDeg: angle, power };
}
