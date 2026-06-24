import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Haptics from "expo-haptics";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  LayoutChangeEvent,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CanvasPlayer, Explosion, GameCanvas } from "@/components/GameCanvas";
import {
  ANIM_STEP,
  BARREL_LEN,
  CRATER_DEPTH,
  CRATER_RADIUS,
  DIRECT_DAMAGE,
  MAX_DRAG,
  MAX_HP,
  MAX_SPEED,
  MIN_POWER,
  SPLASH_MAX,
  SPLASH_RADIUS,
  TANK_R,
} from "@/constants/game";
import { theme } from "@/constants/theme";
import { Difficulty, planAIShot } from "@/lib/ai";
import {
  initAudio,
  isMuted,
  playSfx,
  setMuted as setAudioMuted,
  startMusic,
  stopMusic,
} from "@/lib/audio";
import {
  BLOCK_BLAST_RADIUS,
  BlockGrid,
  blockRects,
  BlockRect,
  createBlockGrid,
  damageBlocks,
  populateStructures,
} from "@/lib/blocks";
import { simulateShot, SimOpts, Target } from "@/lib/physics";
import { recordGame } from "@/lib/storage";
import {
  craterAt,
  generateTerrain,
  groundYAt,
  ridgePath,
  Terrain,
  terrainPath,
  Vec,
} from "@/lib/terrain";

type Phase =
  | "aiming"
  | "firing"
  | "resolving"
  | "cpuThinking"
  | "roundover"
  | "gameover";

interface PlayerState {
  x: number;
  y: number;
  baseY: number;
  facing: 1 | -1;
  hp: number;
}

interface Aim {
  angleDeg: number;
  power: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function aimToVelocity(angleDeg: number, power: number, facing: 1 | -1): Vec {
  const a = (angleDeg * Math.PI) / 180;
  return {
    x: facing * Math.cos(a) * power * MAX_SPEED,
    y: -Math.sin(a) * power * MAX_SPEED,
  };
}

function muzzleOf(p: PlayerState, angleDeg: number): Vec {
  const a = (angleDeg * Math.PI) / 180;
  return {
    x: p.x + p.facing * Math.cos(a) * BARREL_LEN,
    y: p.y - Math.sin(a) * BARREL_LEN,
  };
}

function targetOf(p: PlayerState): Target {
  return { x: p.x, y: p.y, r: TANK_R + 5 };
}

function randomWind(): number {
  return Math.round((Math.random() * 2 - 1) * 100) / 100;
}

export default function GameScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    mode?: string;
    difficulty?: string;
    bestOf?: string;
  }>();
  const mode: "cpu" | "2p" = params.mode === "2p" ? "2p" : "cpu";
  const difficulty: Difficulty =
    params.difficulty === "easy"
      ? "easy"
      : params.difficulty === "hard"
        ? "hard"
        : "medium";
  const bestOf = params.bestOf === "5" ? 5 : 3;
  const needed = Math.floor(bestOf / 2) + 1;

  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [terrain, setTerrain] = useState<Terrain | null>(null);
  const [blocks, setBlocks] = useState<BlockGrid | null>(null);
  const [players, setPlayers] = useState<PlayerState[]>([]);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [phase, setPhase] = useState<Phase>("aiming");
  const [wind, setWind] = useState(0);
  const [aim, setAim] = useState<Aim>({ angleDeg: 45, power: 0.55 });
  const [projectile, setProjectile] = useState<Vec | null>(null);
  const [trail, setTrail] = useState<Vec[]>([]);
  const [explosion, setExplosion] = useState<Explosion | null>(null);
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [round, setRound] = useState(1);
  const [roundWinner, setRoundWinner] = useState<0 | 1 | null>(null);
  const [matchWinner, setMatchWinner] = useState<0 | 1 | null>(null);
  const [muted, setMutedState] = useState(false);
  const [, setRenderTick] = useState(0);

  // Refs to avoid stale closures inside RAF / PanResponder.
  const terrainRef = useRef<Terrain | null>(null);
  const blocksRef = useRef<BlockGrid | null>(null);
  const playersRef = useRef<PlayerState[]>([]);
  const turnRef = useRef<0 | 1>(0);
  const phaseRef = useRef<Phase>("aiming");
  const windRef = useRef(0);
  const aimRef = useRef<Aim>(aim);
  // Last angle/force each player fired this round, restored on their next turn.
  const lastAimRef = useRef<[Aim, Aim]>([
    { angleDeg: 45, power: 0.55 },
    { angleDeg: 45, power: 0.55 },
  ]);
  const dimsRef = useRef<{ w: number; h: number } | null>(null);
  const scoresRef = useRef<[number, number]>([0, 0]);
  const rafRef = useRef<number | null>(null);
  const boomRafRef = useRef<number | null>(null);
  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  terrainRef.current = terrain;
  blocksRef.current = blocks;
  playersRef.current = players;
  turnRef.current = turn;
  phaseRef.current = phase;
  windRef.current = wind;
  aimRef.current = aim;
  dimsRef.current = dims;
  scoresRef.current = scores;

  const p1Label = mode === "cpu" ? "Você" : "Jogador 1";
  const p2Label = mode === "cpu" ? "CPU" : "Jogador 2";

  const clearTimers = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (boomRafRef.current) cancelAnimationFrame(boomRafRef.current);
    rafRef.current = null;
    boomRafRef.current = null;
    timeoutsRef.current.forEach(clearTimeout);
    timeoutsRef.current = [];
  }, []);

  // Schedule a timeout that removes its own handle once it fires, so the
  // bookkeeping array does not grow unbounded across long sessions.
  const schedule = useCallback((fn: () => void, ms: number) => {
    const handle = setTimeout(() => {
      timeoutsRef.current = timeoutsRef.current.filter((h) => h !== handle);
      fn();
    }, ms);
    timeoutsRef.current.push(handle);
  }, []);

  const placePlayers = useCallback((t: Terrain): PlayerState[] => {
    const leftX = t.width * 0.1;
    const rightX = t.width * 0.9;
    const make = (x: number, facing: 1 | -1): PlayerState => {
      const baseY = groundYAt(t, x);
      return { x, y: baseY - TANK_R * 0.85, baseY, facing, hp: MAX_HP };
    };
    return [make(leftX, 1), make(rightX, -1)];
  }, []);

  // Build one round (fresh terrain + structures), keeping the match score.
  const startRound = useCallback(
    (w: number, h: number) => {
      clearTimers();
      const t = generateTerrain(w, h);
      const grid = createBlockGrid(w, h);
      populateStructures(grid, t);
      const ps = placePlayers(t);
      setTerrain(t);
      setBlocks(grid);
      setPlayers(ps);
      setTurn(0);
      turnRef.current = 0;
      setRoundWinner(null);
      setProjectile(null);
      setTrail([]);
      setExplosion(null);
      setWind(randomWind());
      lastAimRef.current = [
        { angleDeg: 45, power: 0.55 },
        { angleDeg: 45, power: 0.55 },
      ];
      setAim({ angleDeg: 45, power: 0.55 });
      setPhase("aiming");
      phaseRef.current = "aiming";
      setRenderTick((v) => v + 1);
    },
    [clearTimers, placePlayers],
  );

  // Start a brand-new match (reset scores).
  const startMatch = useCallback(
    (w: number, h: number) => {
      setScores([0, 0]);
      scoresRef.current = [0, 0];
      setRound(1);
      setMatchWinner(null);
      startRound(w, h);
    },
    [startRound],
  );

  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { width, height } = e.nativeEvent.layout;
      if (width < 2 || height < 2) return;
      if (dimsRef.current) return;
      const d = { w: width, h: height };
      setDims(d);
      dimsRef.current = d;
      startMatch(width, height);
    },
    [startMatch],
  );

  // Audio lifecycle.
  useEffect(() => {
    initAudio();
    setMutedState(isMuted());
    startMusic();
    return () => {
      stopMusic();
      clearTimers();
    };
  }, [clearTimers]);

  const settleTanks = useCallback(
    (t: Terrain, ps: PlayerState[]): PlayerState[] => {
      return ps.map((p) => {
        const baseY = groundYAt(t, p.x);
        return { ...p, baseY, y: baseY - TANK_R * 0.85 };
      });
    },
    [],
  );

  const nextTurn = useCallback(
    (justPlayed: 0 | 1) => {
      const next: 0 | 1 = justPlayed === 0 ? 1 : 0;
      setTurn(next);
      turnRef.current = next;
      setWind(randomWind());
      // Restore the incoming player's last shot for this round.
      setAim(lastAimRef.current[next]);

      if (mode === "cpu" && next === 1) {
        setPhase("cpuThinking");
        phaseRef.current = "cpuThinking";
        schedule(() => runCpuTurn(), 950);
      } else {
        setPhase("aiming");
        phaseRef.current = "aiming";
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, schedule],
  );

  const finishRound = useCallback(
    (loser: 0 | 1) => {
      const win: 0 | 1 = loser === 0 ? 1 : 0;
      const next: [number, number] = [...scoresRef.current];
      next[win] += 1;
      scoresRef.current = next;
      setScores(next);

      if (next[win] >= needed) {
        setMatchWinner(win);
        setPhase("gameover");
        phaseRef.current = "gameover";
        recordGame(mode, win === 0);
        playSfx("win");
        if (Platform.OS !== "web") {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      } else {
        setRoundWinner(win);
        setPhase("roundover");
        phaseRef.current = "roundover";
        if (Platform.OS !== "web") {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }
      }
    },
    [mode, needed],
  );

  const resolveImpact = useCallback(
    (
      impact: Vec,
      outcome: "enemy" | "self" | "terrain" | "out",
      shooter: 0 | 1,
      hitBlock: boolean,
    ) => {
      setPhase("resolving");
      phaseRef.current = "resolving";
      setProjectile(null);
      setTrail([]);

      const t = terrainRef.current;
      const grid = blocksRef.current;
      if (grid) {
        damageBlocks(grid, impact.x, impact.y, BLOCK_BLAST_RADIUS);
      }
      if (t) {
        // Only carve the ground when the blast happened at/near ground level,
        // so a hit high on a tree/mountain does not dig the soil far below.
        const gy = groundYAt(t, impact.x);
        if (impact.y >= gy - 10) {
          craterAt(t, impact.x, CRATER_RADIUS, CRATER_DEPTH);
        }
      }
      setRenderTick((v) => v + 1);

      const enemyIdx: 0 | 1 = shooter === 0 ? 1 : 0;
      const ps = playersRef.current;
      const enemy = ps[enemyIdx];
      const self = ps[shooter];

      let dmgEnemy = 0;
      let dmgSelf = 0;
      if (outcome === "enemy") dmgEnemy = DIRECT_DAMAGE;
      if (outcome === "self") dmgSelf = DIRECT_DAMAGE * 0.7;

      if (outcome !== "enemy" && enemy) {
        const d = Math.hypot(impact.x - enemy.x, impact.y - enemy.y);
        if (d < SPLASH_RADIUS) {
          dmgEnemy = Math.max(dmgEnemy, SPLASH_MAX * (1 - d / SPLASH_RADIUS));
        }
      }
      if (outcome !== "self" && self) {
        const d = Math.hypot(impact.x - self.x, impact.y - self.y);
        if (d < SPLASH_RADIUS) {
          dmgSelf = Math.max(dmgSelf, SPLASH_MAX * (1 - d / SPLASH_RADIUS));
        }
      }

      const color =
        outcome === "enemy"
          ? enemyIdx === 0
            ? theme.p1
            : theme.p2
          : theme.shellGlow;
      // A clean hit on a mountain (no tank damage) gets a smaller "mini" burst.
      const miniHit = hitBlock && dmgEnemy <= 0 && dmgSelf <= 0;
      setExplosion({
        x: impact.x,
        y: impact.y,
        progress: 0,
        color,
        scale: miniHit ? 0.5 : 1,
      });
      playSfx("explosion");

      if (Platform.OS !== "web") {
        if (dmgEnemy > 0) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        }
      }

      // animate explosion
      const animateBoom = () => {
        setExplosion((prev) => {
          if (!prev) return prev;
          const progress = prev.progress + 0.045;
          if (progress >= 1) return null;
          boomRafRef.current = requestAnimationFrame(animateBoom);
          return { ...prev, progress };
        });
      };
      boomRafRef.current = requestAnimationFrame(animateBoom);

      // apply damage + settle tanks
      setPlayers((prev) => {
        const updated = prev.map((p, i) => {
          let hp = p.hp;
          if (i === enemyIdx) hp = Math.max(0, hp - dmgEnemy);
          if (i === shooter) hp = Math.max(0, hp - dmgSelf);
          return { ...p, hp };
        });
        const settled = terrainRef.current
          ? settleTanks(terrainRef.current, updated)
          : updated;
        return settled;
      });

      schedule(() => {
        const cur = playersRef.current;
        const loser = cur.findIndex((p) => p.hp <= 0);
        if (loser !== -1) {
          finishRound(loser as 0 | 1);
        } else {
          nextTurn(shooter);
        }
      }, 720);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [finishRound, nextTurn, settleTanks, schedule],
  );

  const fire = useCallback(
    (angleDeg: number, power: number) => {
      const t = terrainRef.current;
      const d = dimsRef.current;
      if (!t || !d) return;
      if (phaseRef.current !== "aiming" && phaseRef.current !== "cpuThinking")
        return;

      // Cover web autoplay: a human fire is a user gesture.
      startMusic();

      const idx = turnRef.current;
      const enemyIdx: 0 | 1 = idx === 0 ? 1 : 0;
      const ps = playersRef.current;
      const shooter = ps[idx];
      const enemy = ps[enemyIdx];
      if (!shooter || !enemy) return;

      // Remember this shot so the player resumes from it next turn.
      lastAimRef.current[idx] = { angleDeg, power };

      const origin = muzzleOf(shooter, angleDeg);
      const velocity = aimToVelocity(angleDeg, power, shooter.facing);
      const opts: SimOpts = {
        terrain: t,
        wind: windRef.current,
        self: targetOf(shooter),
        enemy: targetOf(enemy),
        width: d.w,
        height: d.h,
        blocks: blocksRef.current,
      };
      const sim = simulateShot(origin, velocity, opts);

      setPhase("firing");
      phaseRef.current = "firing";
      playSfx("fire");
      if (Platform.OS !== "web") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }

      const pts = sim.points;
      let i = 0;
      const loop = () => {
        i += ANIM_STEP;
        const idxPt = Math.floor(i);
        if (idxPt >= pts.length) {
          resolveImpact(sim.impact, sim.outcome, idx, !!sim.hitBlock);
          return;
        }
        setProjectile(pts[idxPt] ?? null);
        const from = Math.max(0, idxPt - 60);
        const slice: Vec[] = [];
        for (let k = from; k < idxPt; k += 2) {
          const pt = pts[k];
          if (pt) slice.push(pt);
        }
        setTrail(slice);
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    },
    [resolveImpact],
  );

  const runCpuTurn = useCallback(() => {
    const t = terrainRef.current;
    const d = dimsRef.current;
    if (!t || !d) return;
    const ps = playersRef.current;
    const cpu = ps[1];
    const human = ps[0];
    if (!cpu || !human) return;

    const opts: SimOpts = {
      terrain: t,
      wind: windRef.current,
      self: targetOf(cpu),
      enemy: targetOf(human),
      width: d.w,
      height: d.h,
      blocks: blocksRef.current,
    };
    const solution = planAIShot(
      (angleDeg) => muzzleOf(cpu, angleDeg),
      cpu.facing,
      opts,
      difficulty,
    );
    setAim({ angleDeg: Math.round(solution.angleDeg), power: solution.power });
    schedule(() => {
      fire(solution.angleDeg, solution.power);
    }, 650);
  }, [difficulty, fire, schedule]);

  // ---- aiming input (drag) ----
  const isHumanTurn = phase === "aiming" && (mode === "2p" || turn === 0);

  const updateAimFromDrag = useCallback((dx: number, dy: number) => {
    const len = Math.hypot(dx, dy);
    const power = clamp(len / MAX_DRAG, MIN_POWER, 1);
    const angle = clamp(
      (Math.atan2(-dy, Math.max(1, Math.abs(dx))) * 180) / Math.PI,
      0,
      90,
    );
    setAim({ angleDeg: angle, power });
  }, []);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () =>
          phaseRef.current === "aiming" &&
          (mode === "2p" || turnRef.current === 0),
        onMoveShouldSetPanResponder: () =>
          phaseRef.current === "aiming" &&
          (mode === "2p" || turnRef.current === 0),
        onPanResponderMove: (_e, g) => updateAimFromDrag(g.dx, g.dy),
      }),
    [mode, updateAimFromDrag],
  );

  const adjustAngle = (delta: number) => {
    if (Platform.OS !== "web") Haptics.selectionAsync();
    setAim((a) => ({
      ...a,
      angleDeg: clamp(Math.round(a.angleDeg) + delta, 0, 90),
    }));
  };
  const adjustPower = (delta: number) => {
    if (Platform.OS !== "web") Haptics.selectionAsync();
    setAim((a) => ({ ...a, power: clamp(a.power + delta, MIN_POWER, 1) }));
  };

  const commitAngle = (text: string) => {
    const n = parseInt(text, 10);
    if (Number.isFinite(n)) {
      setAim((a) => ({ ...a, angleDeg: clamp(n, 0, 90) }));
    }
  };
  const commitPower = (text: string) => {
    const n = parseInt(text, 10);
    if (Number.isFinite(n)) {
      setAim((a) => ({ ...a, power: clamp(n / 100, MIN_POWER, 1) }));
    }
  };

  const setAngleFraction = (f: number) =>
    setAim((a) => ({ ...a, angleDeg: clamp(Math.round(f * 90), 0, 90) }));
  const setPowerFraction = (f: number) =>
    setAim((a) => ({
      ...a,
      power: clamp(MIN_POWER + f * (1 - MIN_POWER), MIN_POWER, 1),
    }));

  const toggleMute = () => {
    const m = !muted;
    setMutedState(m);
    setAudioMuted(m);
    if (Platform.OS !== "web") Haptics.selectionAsync();
  };

  // ---- derived render data ----
  const tPath = useMemo(
    () => (terrain ? terrainPath(terrain) : ""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [terrain, terrain?.version],
  );

  const blockList: BlockRect[] = useMemo(
    () => (blocks ? blockRects(blocks) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blocks, blocks?.version],
  );

  const hills = useMemo(() => {
    if (!dims) return { far: "", mid: "" };
    return {
      far: ridgePath(dims.w, dims.h, 0.78, 0.05, 2.1),
      mid: ridgePath(dims.w, dims.h, 0.86, 0.04, 4.6),
    };
  }, [dims]);

  const stars = useMemo(() => {
    if (!dims) return [];
    return Array.from({ length: 36 }).map((_, i) => ({
      x: (i * 89.3) % dims.w,
      y: (i * 47.7) % (dims.h * 0.45),
      r: i % 6 === 0 ? 1.6 : 1,
      o: 0.4 + ((i * 7) % 5) * 0.1,
    }));
  }, [dims]);

  const canvasPlayers: CanvasPlayer[] = useMemo(() => {
    return players.map((p, i) => ({
      x: p.x,
      y: p.y,
      baseY: p.baseY,
      facing: p.facing,
      color: i === 0 ? theme.p1 : theme.p2,
      colorDark: i === 0 ? theme.p1Dark : theme.p2Dark,
      active: i === turn && (phase === "aiming" || phase === "cpuThinking"),
      aimAngle: i === turn ? aim.angleDeg : 45,
    }));
  }, [players, turn, aim.angleDeg, phase]);

  const turnColor = turn === 0 ? theme.p1 : theme.p2;
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  let banner = "";
  if (phase === "cpuThinking") banner = "CPU mirando…";
  else if (phase === "firing" || phase === "resolving") banner = "";
  else if (mode === "cpu") banner = turn === 0 ? "Sua vez" : "CPU";
  else banner = turn === 0 ? "Vez do Jogador 1" : "Vez do Jogador 2";

  return (
    <View style={styles.root} onLayout={onLayout}>
      <StatusBar style="light" hidden />

      {dims && terrain && (
        <GameCanvas
          width={dims.w}
          height={dims.h}
          terrainPathD={tPath}
          hillFar={hills.far}
          hillMid={hills.mid}
          sun={{ x: dims.w * 0.5, y: dims.h * 0.34 }}
          stars={stars}
          players={canvasPlayers}
          blocks={blockList}
          projectile={projectile}
          trail={trail}
          explosion={explosion}
        />
      )}

      {/* drag aim layer */}
      <View
        style={[styles.dragLayer, { bottom: 132 + bottomPad }]}
        {...pan.panHandlers}
        pointerEvents={isHumanTurn ? "auto" : "none"}
      />

      {/* top HUD */}
      <View style={[styles.hud, { paddingTop: topPad + 8 }]} pointerEvents="box-none">
        <View style={styles.hudRow}>
          <HealthBar label={p1Label} hp={players[0]?.hp ?? MAX_HP} color={theme.p1} align="left" />
          <View style={styles.hudCenter}>
            <Scoreboard
              s0={scores[0]}
              s1={scores[1]}
              needed={needed}
              bestOf={bestOf}
              round={round}
            />
          </View>
          <HealthBar label={p2Label} hp={players[1]?.hp ?? MAX_HP} color={theme.p2} align="right" />
        </View>

        <View style={styles.windWrap}>
          <WindIndicator wind={wind} />
          {!!banner && (
            <View style={[styles.turnPill, { borderColor: turnColor }]}>
              <View style={[styles.turnDot, { backgroundColor: turnColor }]} />
              <Text style={styles.turnText}>{banner}</Text>
            </View>
          )}
          <View style={styles.topBtns}>
            <Pressable onPress={toggleMute} style={styles.iconBtn} hitSlop={10}>
              <Ionicons
                name={muted ? "volume-mute" : "volume-high"}
                size={18}
                color={theme.text}
              />
            </Pressable>
            <Pressable
              onPress={() => router.replace("/")}
              style={styles.iconBtn}
              hitSlop={10}
            >
              <Ionicons name="close" size={18} color={theme.text} />
            </Pressable>
          </View>
        </View>
      </View>

      {/* bottom controls */}
      {isHumanTurn && (
        <Animated.View
          entering={FadeInUp.duration(250)}
          style={[styles.controls, { paddingBottom: bottomPad + 10 }]}
          pointerEvents="box-none"
        >
          <View style={styles.steppers}>
            <Stepper
              icon="navigate-outline"
              label="Ângulo"
              value={`${Math.round(aim.angleDeg)}°`}
              editValue={`${Math.round(aim.angleDeg)}`}
              onDec={() => adjustAngle(-1)}
              onInc={() => adjustAngle(1)}
              onCommit={commitAngle}
            />
            <Stepper
              icon="speedometer-outline"
              label="Força"
              value={`${Math.round(aim.power * 100)}%`}
              editValue={`${Math.round(aim.power * 100)}`}
              onDec={() => adjustPower(-0.02)}
              onInc={() => adjustPower(0.02)}
              onCommit={commitPower}
            />
            <Pressable
              onPress={() => fire(aim.angleDeg, aim.power)}
              style={({ pressed }) => [styles.fireBtn, pressed && { transform: [{ scale: 0.97 }] }]}
            >
              <LinearGradient
                colors={[turnColor, turn === 0 ? "#2bb6c9" : "#e07f24"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.fireGrad}
              >
                <Ionicons name="flame" size={20} color="#06121a" />
                <Text style={styles.fireText}>ATIRAR</Text>
              </LinearGradient>
            </Pressable>
          </View>
          <View style={styles.sliders}>
            <AimSlider
              icon="navigate-outline"
              color={turnColor}
              fraction={clamp(aim.angleDeg / 90, 0, 1)}
              onChange={setAngleFraction}
            />
            <AimSlider
              icon="speedometer-outline"
              color={turnColor}
              fraction={clamp((aim.power - MIN_POWER) / (1 - MIN_POWER), 0, 1)}
              onChange={setPowerFraction}
            />
          </View>
          <Text style={styles.hint}>
            Arraste na tela ou use as barras · toque no número para digitar
          </Text>
        </Animated.View>
      )}

      {/* round-over overlay (match continues) */}
      {phase === "roundover" && roundWinner !== null && (
        <Animated.View entering={FadeIn.duration(280)} style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Ionicons
              name="ribbon"
              size={38}
              color={roundWinner === 0 ? theme.p1 : theme.p2}
            />
            <Text style={styles.overlayKicker}>FIM DA RODADA {round}</Text>
            <Text style={styles.overlayTitle}>
              {(roundWinner === 0 ? p1Label : p2Label) + " venceu a rodada"}
            </Text>
            <Text style={styles.overlayScore}>
              {p1Label} {scores[0]} — {scores[1]} {p2Label}
            </Text>
            <Pressable
              onPress={() => {
                if (dimsRef.current) {
                  setRound((r) => r + 1);
                  startRound(dimsRef.current.w, dimsRef.current.h);
                }
              }}
              style={styles.againBtn}
            >
              <LinearGradient
                colors={[theme.p1, "#2bb6c9"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.againGrad}
              >
                <Ionicons name="play" size={18} color="#06121a" />
                <Text style={styles.againText}>Próxima rodada</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </Animated.View>
      )}

      {/* match-over overlay */}
      {phase === "gameover" && matchWinner !== null && (
        <Animated.View entering={FadeIn.duration(300)} style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Ionicons
              name="trophy"
              size={42}
              color={matchWinner === 0 ? theme.p1 : theme.p2}
            />
            <Text style={styles.overlayKicker}>MELHOR DE {bestOf}</Text>
            <Text style={styles.overlayTitle}>
              {mode === "cpu"
                ? matchWinner === 0
                  ? "Você venceu o duelo!"
                  : "A CPU venceu o duelo"
                : `${matchWinner === 0 ? p1Label : p2Label} venceu o duelo!`}
            </Text>
            <Text style={styles.overlayScore}>
              {p1Label} {scores[0]} — {scores[1]} {p2Label}
            </Text>
            <Pressable
              onPress={() => {
                if (dimsRef.current) {
                  startMatch(dimsRef.current.w, dimsRef.current.h);
                }
              }}
              style={styles.againBtn}
            >
              <LinearGradient
                colors={[theme.p1, "#2bb6c9"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.againGrad}
              >
                <Ionicons name="refresh" size={18} color="#06121a" />
                <Text style={styles.againText}>Jogar de novo</Text>
              </LinearGradient>
            </Pressable>
            <Pressable onPress={() => router.replace("/")} style={styles.menuBtn}>
              <Text style={styles.menuText}>Voltar ao menu</Text>
            </Pressable>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

function Scoreboard({
  s0,
  s1,
  needed,
  bestOf,
  round,
}: {
  s0: number;
  s1: number;
  needed: number;
  bestOf: number;
  round: number;
}) {
  return (
    <View style={styles.scoreboard}>
      <View style={styles.scoreRow}>
        <Pips count={needed} filled={s0} color={theme.p1} />
        <Text style={styles.scoreNum}>
          {s0}
          <Text style={styles.scoreDash}> · </Text>
          {s1}
        </Text>
        <Pips count={needed} filled={s1} color={theme.p2} />
      </View>
      <Text style={styles.scoreMeta}>
        Melhor de {bestOf} · Rodada {round}
      </Text>
    </View>
  );
}

function Pips({ count, filled, color }: { count: number; filled: number; color: string }) {
  return (
    <View style={styles.pips}>
      {Array.from({ length: count }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.pip,
            { borderColor: color },
            i < filled && { backgroundColor: color },
          ]}
        />
      ))}
    </View>
  );
}

function HealthBar({
  label,
  hp,
  color,
  align,
}: {
  label: string;
  hp: number;
  color: string;
  align: "left" | "right";
}) {
  const pct = clamp(hp / MAX_HP, 0, 1);
  return (
    <View style={[styles.hpWrap, align === "right" && { alignItems: "flex-end" }]}>
      <Text style={styles.hpLabel}>{label}</Text>
      <View style={styles.hpTrack}>
        <View
          style={[
            styles.hpFill,
            {
              width: `${pct * 100}%`,
              backgroundColor: color,
              alignSelf: align === "right" ? "flex-end" : "flex-start",
            },
          ]}
        />
      </View>
    </View>
  );
}

function WindIndicator({ wind }: { wind: number }) {
  const strength = Math.abs(wind);
  const right = wind >= 0;
  const bars = Math.round(strength * 4);
  return (
    <View style={styles.windPill}>
      <Ionicons
        name={right ? "arrow-forward" : "arrow-back"}
        size={14}
        color={theme.text}
      />
      <Text style={styles.windText}>VENTO</Text>
      <View style={styles.windBars}>
        {Array.from({ length: 4 }).map((_, i) => (
          <View
            key={i}
            style={[
              styles.windBar,
              i < bars && { backgroundColor: theme.shellGlow, opacity: 1 },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

function Stepper({
  icon,
  label,
  value,
  editValue,
  onDec,
  onInc,
  onCommit,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  editValue: string;
  onDec: () => void;
  onInc: () => void;
  onCommit: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const holdTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopHold = useCallback(() => {
    if (holdTimeout.current) clearTimeout(holdTimeout.current);
    if (holdInterval.current) clearInterval(holdInterval.current);
    holdTimeout.current = null;
    holdInterval.current = null;
  }, []);

  useEffect(() => stopHold, [stopHold]);

  // A quick tap does one step; holding repeats at ~3 units / second.
  const startHold = (fn: () => void) => {
    fn();
    holdTimeout.current = setTimeout(() => {
      holdInterval.current = setInterval(fn, 333);
    }, 350);
  };

  const commit = () => {
    setEditing(false);
    onCommit(text);
  };

  return (
    <View style={styles.stepper}>
      <View style={styles.stepperHead}>
        <Ionicons name={icon} size={13} color={theme.muted} />
        <Text style={styles.stepperLabel}>{label}</Text>
      </View>
      <View style={styles.stepperBody}>
        <Pressable
          onPressIn={() => startHold(onDec)}
          onPressOut={stopHold}
          style={styles.stepBtn}
          hitSlop={6}
        >
          <Ionicons name="remove" size={18} color={theme.text} />
        </Pressable>
        {editing ? (
          <TextInput
            style={styles.stepValueInput}
            value={text}
            onChangeText={setText}
            keyboardType="number-pad"
            autoFocus
            selectTextOnFocus
            maxLength={4}
            returnKeyType="done"
            onBlur={commit}
            onSubmitEditing={commit}
          />
        ) : (
          <Pressable
            onPress={() => {
              setText(editValue);
              setEditing(true);
            }}
            hitSlop={6}
          >
            <Text style={styles.stepValue}>{value}</Text>
          </Pressable>
        )}
        <Pressable
          onPressIn={() => startHold(onInc)}
          onPressOut={stopHold}
          style={styles.stepBtn}
          hitSlop={6}
        >
          <Ionicons name="add" size={18} color={theme.text} />
        </Pressable>
      </View>
    </View>
  );
}

function AimSlider({
  icon,
  color,
  fraction,
  onChange,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  fraction: number;
  onChange: (f: number) => void;
}) {
  const wRef = useRef(0);
  const startFrac = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          const w = wRef.current || 1;
          const f = clamp(e.nativeEvent.locationX / w, 0, 1);
          startFrac.current = f;
          onChangeRef.current(f);
        },
        onPanResponderMove: (_e, g) => {
          const w = wRef.current || 1;
          const f = clamp(startFrac.current + g.dx / w, 0, 1);
          onChangeRef.current(f);
        },
      }),
    [],
  );

  const pct = `${clamp(fraction, 0, 1) * 100}%` as const;

  return (
    <View style={styles.sliderRow}>
      <Ionicons name={icon} size={13} color={theme.muted} />
      <View
        style={styles.sliderTrack}
        onLayout={(e) => {
          wRef.current = e.nativeEvent.layout.width;
        }}
        {...pan.panHandlers}
      >
        <View style={styles.sliderTrackBg} />
        <View style={[styles.sliderFill, { width: pct, backgroundColor: color }]} />
        <View style={[styles.sliderThumb, { left: pct, borderColor: color }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  dragLayer: { position: "absolute", left: 0, right: 0, top: 0 },

  hud: { position: "absolute", left: 0, right: 0, top: 0, paddingHorizontal: 14 },
  hudRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  hudCenter: { flex: 1, alignItems: "center" },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },

  hpWrap: { width: 92, gap: 4 },
  hpLabel: { color: theme.text, fontFamily: "Inter_600SemiBold", fontSize: 12 },
  hpTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.track,
    overflow: "hidden",
  },
  hpFill: { height: "100%", borderRadius: 4 },

  scoreboard: { alignItems: "center", gap: 3 },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  scoreNum: {
    color: theme.text,
    fontFamily: "Inter_700Bold",
    fontSize: 17,
  },
  scoreDash: { color: theme.muted, fontFamily: "Inter_500Medium" },
  scoreMeta: { color: theme.muted, fontFamily: "Inter_400Regular", fontSize: 10 },
  pips: { flexDirection: "row", gap: 3 },
  pip: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },

  windWrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 8,
  },
  windPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
  },
  windText: {
    color: theme.muted,
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 1,
  },
  windBars: { flexDirection: "row", gap: 2, alignItems: "flex-end" },
  windBar: {
    width: 3,
    height: 10,
    borderRadius: 1.5,
    backgroundColor: theme.track,
    opacity: 0.6,
  },
  turnPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: theme.card,
    borderWidth: 1,
  },
  turnDot: { width: 7, height: 7, borderRadius: 4 },
  turnText: { color: theme.text, fontFamily: "Inter_600SemiBold", fontSize: 12 },
  topBtns: { flexDirection: "row", gap: 6, position: "absolute", right: 0 },

  controls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    gap: 6,
  },
  steppers: { flexDirection: "row", gap: 10, alignItems: "stretch" },
  stepper: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 4,
  },
  stepperHead: { flexDirection: "row", alignItems: "center", gap: 5 },
  stepperLabel: { color: theme.muted, fontFamily: "Inter_500Medium", fontSize: 11 },
  stepperBody: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  stepValue: {
    color: theme.text,
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    minWidth: 52,
    textAlign: "center",
  },
  stepValueInput: {
    color: theme.text,
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    minWidth: 52,
    textAlign: "center",
    padding: 0,
    borderBottomWidth: 1.5,
    borderColor: theme.shellGlow,
  },
  sliders: { gap: 8, marginTop: 2 },
  sliderRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sliderTrack: { flex: 1, height: 26, justifyContent: "center" },
  sliderTrackBg: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  sliderFill: { position: "absolute", left: 0, height: 6, borderRadius: 3 },
  sliderThumb: {
    position: "absolute",
    top: 5,
    width: 16,
    height: 16,
    borderRadius: 8,
    marginLeft: -8,
    backgroundColor: theme.text,
    borderWidth: 2,
  },
  fireBtn: { borderRadius: 16, overflow: "hidden", width: 116 },
  fireGrad: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  fireText: {
    color: "#06121a",
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    letterSpacing: 1,
  },
  hint: {
    color: theme.muted,
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    textAlign: "center",
  },

  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(5,8,22,0.74)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  overlayCard: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 24,
    backgroundColor: theme.cardSolid,
    borderWidth: 1,
    borderColor: theme.cardBorder,
    padding: 22,
    alignItems: "center",
    gap: 8,
  },
  overlayKicker: {
    color: theme.shellGlow,
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 3,
    marginTop: 2,
  },
  overlayTitle: {
    color: theme.text,
    fontFamily: "Inter_700Bold",
    fontSize: 21,
    textAlign: "center",
  },
  overlayScore: {
    color: theme.muted,
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    marginBottom: 4,
  },
  againBtn: { borderRadius: 14, overflow: "hidden", width: "100%", marginTop: 4 },
  againGrad: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  againText: {
    color: "#06121a",
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    letterSpacing: 1,
  },
  menuBtn: { paddingVertical: 10 },
  menuText: { color: theme.muted, fontFamily: "Inter_500Medium", fontSize: 14 },
});
