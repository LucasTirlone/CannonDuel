/**
 * Game palette for Bang Artillery — a single, cohesive dusk theme.
 * Used directly by game screens (no light/dark switching for the game surface).
 */
export const theme = {
  bg: "#0b1026",
  skyTop: "#0b1026",
  skyMid: "#3b1d6e",
  skyGlow: "#ff7a59",
  sun: "#ffd479",
  hillFar: "#241a4d",
  hillMid: "#19224f",
  ground: "#0f1a33",
  groundLip: "#5be0c9",

  p1: "#37e0d4",
  p1Dark: "#0f8f86",
  p2: "#ff9f45",
  p2Dark: "#c46a17",

  shell: "#fff4cf",
  shellGlow: "#ffcf5c",

  text: "#f5f7ff",
  muted: "#aab0d8",
  card: "rgba(18,22,48,0.78)",
  cardSolid: "#12162f",
  cardBorder: "rgba(255,255,255,0.10)",
  danger: "#ff5d73",
  track: "rgba(255,255,255,0.12)",
} as const;

export type PlayerColor = {
  main: string;
  dark: string;
};

/**
 * Per-match background scenes. The match picks one at random so the sky,
 * sun/moon glow, hills, ground and star visibility vary between games.
 */
export type Scene = {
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

export const scenes: Record<"night" | "afternoon" | "day", Scene> = {
  night: {
    kind: "night",
    skyTop: "#05071a",
    skyMid: "#141a40",
    skyGlow: "#2a2d57",
    sunCore: "#f2f5ff",
    sun: "#cdd6ff",
    hillFar: "#13123a",
    hillMid: "#0d1334",
    groundTop: "#0c1730",
    ground: "#070d1f",
    starOpacity: 1,
  },
  afternoon: {
    kind: "afternoon",
    skyTop: "#0b1026",
    skyMid: "#3b1d6e",
    skyGlow: "#ff7a59",
    sunCore: "#fff3c4",
    sun: "#ffd479",
    hillFar: "#241a4d",
    hillMid: "#19224f",
    groundTop: "#1b2c4a",
    ground: "#0f1a33",
    starOpacity: 0.35,
  },
  day: {
    kind: "day",
    skyTop: "#2f74d8",
    skyMid: "#5ea6e6",
    skyGlow: "#cde9ff",
    sunCore: "#ffffff",
    sun: "#fff2b0",
    hillFar: "#3f6fa3",
    hillMid: "#33588a",
    groundTop: "#3a7d4a",
    ground: "#1f5230",
    starOpacity: 0,
  },
};

const SCENE_KEYS = ["night", "afternoon", "day"] as const;

export function randomScene(): Scene {
  const k = SCENE_KEYS[Math.floor(Math.random() * SCENE_KEYS.length)];
  return scenes[k];
}
