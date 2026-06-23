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
