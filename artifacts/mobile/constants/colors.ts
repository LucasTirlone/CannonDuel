/**
 * Semantic design tokens for the mobile app.
 *
 * These tokens mirror the naming conventions used in web artifacts (index.css)
 * so that multi-artifact projects share a cohesive visual identity.
 *
 * Replace the placeholder values below with values that match the project's
 * brand. If a sibling web artifact exists, read its index.css and convert the
 * HSL values to hex so both artifacts use the same palette.
 *
 * To add dark mode, add a `dark` key with the same token names.
 * The useColors() hook will automatically pick it up.
 */

const palette = {
  text: "#f5f7ff",
  tint: "#37e0d4",

  background: "#0b1026",
  foreground: "#f5f7ff",

  card: "#12162f",
  cardForeground: "#f5f7ff",

  primary: "#37e0d4",
  primaryForeground: "#06121a",

  secondary: "#1b2350",
  secondaryForeground: "#f5f7ff",

  muted: "#1b2044",
  mutedForeground: "#aab0d8",

  accent: "#ff9f45",
  accentForeground: "#1a1205",

  destructive: "#ff5d73",
  destructiveForeground: "#ffffff",

  border: "rgba(255,255,255,0.10)",
  input: "#1b2350",
};

const colors = {
  light: palette,
  radius: 18,
};

export default colors;
