import React from "react";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  Polyline,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

import { BARREL_LEN, TANK_R } from "@/constants/game";
import { theme } from "@/constants/theme";
import { BlockRect } from "@/lib/blocks";
import { Vec } from "@/lib/terrain";

const BLOCK_FILL: Record<BlockRect["kind"], string> = {
  trunk: "#6e4a2c",
  leaf: "#3fae5a",
  rock: "#5b6577",
};
const BLOCK_TOP: Record<BlockRect["kind"], string> = {
  trunk: "#875f3b",
  leaf: "#54c46f",
  rock: "#727d92",
};

export interface CanvasPlayer {
  x: number;
  y: number;
  baseY: number;
  facing: 1 | -1;
  color: string;
  colorDark: string;
  active: boolean;
  aimAngle: number;
}

export interface Explosion {
  x: number;
  y: number;
  progress: number;
  color: string;
  scale?: number;
}

interface Props {
  width: number;
  height: number;
  terrainPathD: string;
  hillFar: string;
  hillMid: string;
  sun: Vec;
  stars: { x: number; y: number; r: number; o: number }[];
  clouds: { x: number; y: number; scale: number }[];
  players: CanvasPlayer[];
  blocks: BlockRect[];
  projectile: Vec | null;
  trail: Vec[];
  explosion: Explosion | null;
  scene: {
    kind: "night" | "afternoon" | "day";
    skyTop: string;
    skyMid: string;
    skyGlow: string;
    sunCore: string;
    sun: string;
    hillFar: string;
    hillMid: string;
    groundTop: string;
    ground: string;
    starOpacity: number;
  };
}

function BlocksLayerBase({ blocks }: { blocks: BlockRect[] }) {
  return (
    <G>
      {blocks.map((b, i) => (
        <G key={i}>
          <Rect
            x={b.x}
            y={b.y}
            width={b.w}
            height={b.h}
            rx={b.kind === "leaf" ? 3 : 1.5}
            fill={BLOCK_FILL[b.kind]}
          />
          <Rect
            x={b.x}
            y={b.y}
            width={b.w}
            height={b.h * 0.4}
            rx={b.kind === "leaf" ? 3 : 1.5}
            fill={BLOCK_TOP[b.kind]}
            opacity={0.55}
          />
        </G>
      ))}
    </G>
  );
}
const BlocksLayer = React.memo(BlocksLayerBase);

function Tank({ p }: { p: CanvasPlayer }) {
  const a = (p.aimAngle * Math.PI) / 180;
  const bx = p.x + p.facing * Math.cos(a) * BARREL_LEN;
  const by = p.y - Math.sin(a) * BARREL_LEN;
  return (
    <G>
      {/* shadow */}
      <Ellipse
        cx={p.x}
        cy={p.baseY + 3}
        rx={TANK_R * 1.15}
        ry={TANK_R * 0.4}
        fill="rgba(0,0,0,0.35)"
      />
      {p.active && (
        <Circle
          cx={p.x}
          cy={p.y}
          r={TANK_R * 1.7}
          fill="none"
          stroke={p.color}
          strokeWidth={2}
          opacity={0.45}
        />
      )}
      {/* treads / base */}
      <Rect
        x={p.x - TANK_R}
        y={p.baseY - TANK_R * 0.5}
        width={TANK_R * 2}
        height={TANK_R * 0.7}
        rx={TANK_R * 0.35}
        fill={p.colorDark}
      />
      {/* hull */}
      <Rect
        x={p.x - TANK_R * 0.8}
        y={p.baseY - TANK_R * 0.95}
        width={TANK_R * 1.6}
        height={TANK_R * 0.6}
        rx={TANK_R * 0.3}
        fill={p.color}
      />
      {/* barrel */}
      <Line
        x1={p.x}
        y1={p.y}
        x2={bx}
        y2={by}
        stroke={p.colorDark}
        strokeWidth={8}
        strokeLinecap="round"
      />
      <Line
        x1={p.x}
        y1={p.y}
        x2={bx}
        y2={by}
        stroke={p.color}
        strokeWidth={3.5}
        strokeLinecap="round"
      />
      {/* turret */}
      <Circle cx={p.x} cy={p.y} r={TANK_R * 0.62} fill={p.color} />
      <Circle cx={p.x} cy={p.y} r={TANK_R * 0.3} fill={p.colorDark} />
    </G>
  );
}

function Moon({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <G>
      <Circle cx={cx} cy={cy} r={r} fill="#eef1ff" />
      <Circle cx={cx - r * 0.35} cy={cy - r * 0.28} r={r * 0.22} fill="#d3d9f2" opacity={0.6} />
      <Circle cx={cx + r * 0.3} cy={cy + r * 0.15} r={r * 0.14} fill="#d3d9f2" opacity={0.55} />
      <Circle cx={cx - r * 0.05} cy={cy + r * 0.4} r={r * 0.17} fill="#d3d9f2" opacity={0.5} />
      <Circle cx={cx + r * 0.42} cy={cy - r * 0.32} r={r * 0.09} fill="#d3d9f2" opacity={0.5} />
    </G>
  );
}

function Sun({
  cx,
  cy,
  r,
  core,
  color,
}: {
  cx: number;
  cy: number;
  r: number;
  core: string;
  color: string;
}) {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    const inner = r * 1.25;
    const outer = r * 1.65;
    return {
      x1: cx + Math.cos(a) * inner,
      y1: cy + Math.sin(a) * inner,
      x2: cx + Math.cos(a) * outer,
      y2: cy + Math.sin(a) * outer,
    };
  });
  return (
    <G>
      {rays.map((ln, i) => (
        <Line
          key={i}
          x1={ln.x1}
          y1={ln.y1}
          x2={ln.x2}
          y2={ln.y2}
          stroke={color}
          strokeWidth={r * 0.1}
          strokeLinecap="round"
          opacity={0.55}
        />
      ))}
      <Circle cx={cx} cy={cy} r={r} fill={core} />
      <Circle cx={cx} cy={cy} r={r * 0.7} fill={color} opacity={0.5} />
    </G>
  );
}

function Cloud({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <G opacity={0.85}>
      <Ellipse cx={x} cy={y} rx={26 * scale} ry={13 * scale} fill="#ffffff" />
      <Ellipse cx={x - 20 * scale} cy={y + 4 * scale} rx={17 * scale} ry={10 * scale} fill="#ffffff" />
      <Ellipse cx={x + 22 * scale} cy={y + 3 * scale} rx={19 * scale} ry={11 * scale} fill="#ffffff" />
      <Ellipse cx={x + 2 * scale} cy={y - 8 * scale} rx={18 * scale} ry={12 * scale} fill="#ffffff" />
    </G>
  );
}

function GameCanvasBase({
  width,
  height,
  terrainPathD,
  hillFar,
  hillMid,
  sun,
  stars,
  clouds,
  players,
  blocks,
  projectile,
  trail,
  explosion,
  scene,
}: Props) {
  const trailPoints = trail.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  return (
    <Svg width={width} height={height} style={{ position: "absolute" }}>
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={scene.skyTop} />
          <Stop offset="0.55" stopColor={scene.skyMid} />
          <Stop offset="1" stopColor={scene.skyGlow} />
        </LinearGradient>
        <RadialGradient id="sun" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={scene.sunCore} stopOpacity={1} />
          <Stop offset="0.6" stopColor={scene.sun} stopOpacity={0.9} />
          <Stop offset="1" stopColor={scene.sun} stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={scene.groundTop} />
          <Stop offset="1" stopColor={scene.ground} />
        </LinearGradient>
        <RadialGradient id="boom" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#ffffff" stopOpacity={0.95} />
          <Stop offset="0.4" stopColor={theme.shellGlow} stopOpacity={0.9} />
          <Stop offset="1" stopColor="#ff6a3d" stopOpacity={0} />
        </RadialGradient>
      </Defs>

      <Rect x={0} y={0} width={width} height={height} fill="url(#sky)" />

      {scene.starOpacity > 0 &&
        stars.map((s, i) => (
          <Circle
            key={i}
            cx={s.x}
            cy={s.y}
            r={s.r}
            fill="#ffffff"
            opacity={s.o * scene.starOpacity}
          />
        ))}

      <Circle cx={sun.x} cy={sun.y} r={width * 0.15} fill="url(#sun)" opacity={0.85} />

      {scene.kind === "night" ? (
        <Moon cx={sun.x} cy={sun.y} r={width * 0.075} />
      ) : (
        <Sun cx={sun.x} cy={sun.y} r={width * 0.08} core={scene.sunCore} color={scene.sun} />
      )}

      {scene.kind === "day" &&
        clouds.map((c, i) => <Cloud key={i} x={c.x} y={c.y} scale={c.scale} />)}

      <Path d={hillFar} fill={scene.hillFar} opacity={0.9} />
      <Path d={hillMid} fill={scene.hillMid} />

      <Path d={terrainPathD} fill="url(#ground)" />

      <BlocksLayer blocks={blocks} />

      {players.map((p, i) => (
        <Tank key={i} p={p} />
      ))}

      {/* projectile trail */}
      {trail.length > 1 && (
        <Polyline
          points={trailPoints}
          fill="none"
          stroke={theme.shellGlow}
          strokeWidth={3}
          strokeLinecap="round"
          opacity={0.5}
        />
      )}

      {projectile && (
        <G>
          <Circle cx={projectile.x} cy={projectile.y} r={11} fill={theme.shellGlow} opacity={0.35} />
          <Circle cx={projectile.x} cy={projectile.y} r={5} fill={theme.shell} />
        </G>
      )}

      {explosion && explosion.progress < 1 && (
        <G>
          <Circle
            cx={explosion.x}
            cy={explosion.y}
            r={(10 + explosion.progress * 70) * (explosion.scale ?? 1)}
            fill="url(#boom)"
            opacity={1 - explosion.progress}
          />
          <Circle
            cx={explosion.x}
            cy={explosion.y}
            r={(6 + explosion.progress * 78) * (explosion.scale ?? 1)}
            fill="none"
            stroke={theme.shellGlow}
            strokeWidth={2.5}
            opacity={(1 - explosion.progress) * 0.8}
          />
        </G>
      )}
    </Svg>
  );
}

export const GameCanvas = React.memo(GameCanvasBase);
