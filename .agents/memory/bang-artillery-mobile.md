---
name: Bang Artillery mobile artifact
description: Durable quirks for the Expo/RN artillery game at artifacts/mobile
---

# Bang Artillery (artifacts/mobile)

- **Never start the Expo server via CLI.** Use `restart_workflow` on `artifacts/mobile: expo`. Starting expo manually conflicts with the managed workflow.
  **Why:** the workflow owns the port/proxy; a second server breaks the preview.

- **Landscape orientation lock is native-only.** `app.json` `orientation: "landscape"` does NOT rotate the web preview iframe — it stays portrait by default. That is expected; verify landscape on a device, not the web screenshot.
  **But** the mobile artifact's canvas frame CAN be set to landscape via `applyCanvasActions` `resize` (e.g. w:910,h:450) — the resize holds for the mobile artifact frame; it does not snap back to portrait. Do this so the user can see/play horizontal.

- **Shell flight speed is decoupled from physics via `ANIM_STEP` (constants/game.ts).** It is the per-frame stride over precomputed trajectory points; the ballistic sim (`SIM_DT`/`simulateShot`) is independent. Lower `ANIM_STEP` = slower visible flight, identical aim/landing. Purely point-step based, so very high arcs can run long.

- **Web layout insets are hardcoded** (top 67 / bottom 34) because `useSafeAreaInsets` returns 0 on web. Real device uses the insets.

- **RAF/PanResponder use refs, not state**, to avoid stale closures in the game loop. Keep that pattern when touching `app/game.tsx`.

- **Audio (`lib/audio.ts`, expo-audio):** `startMusic()` must stay idempotent (guard on `player.playing`) — `fire()` calls it every shot as a web-autoplay-gesture retry, so a non-idempotent version restarts the BGM loop on every shot.
  **Why:** web blocks autoplay until a user gesture; the first human fire is the gesture.

- **recordGame is per-match, not per-round.** Best-of-N: `needed = floor(bestOf/2)+1`; call `recordGame` only when a player reaches `needed` (in `finishRound`).
